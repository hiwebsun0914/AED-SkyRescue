"""DJI RC-N1/N1C serial telemetry -> SkyRescue localhost UDP.

Protocol reference: ramysaady/dji-rc-simulator-bridge (see THIRD_PARTY.md).
Independent implementation: bounded streaming parser, CRC checks, freshness
watchdog, normalized browser-style axes; no vgamepad or aircraft commands.
"""
import argparse
import json
import socket
import sys
import time

POLL = bytes.fromhex('55 0d 04 33 0a 06 eb 34 40 06 01 74 24')
BUTTON_POLL = bytes.fromhex('55 0d 04 33 0a 06 eb 34 40 06 27 40 60')
TIMEOUT = 0.4


def crc8(data):
    value = 0x77
    for byte in data:
        value ^= byte
        for _ in range(8):
            value = (value >> 1) ^ (0x8C if value & 1 else 0)
    return value


def crc16(data):
    value = 0x3692
    for byte in data:
        value ^= byte
        for _ in range(8):
            value = (value >> 1) ^ (0x8408 if value & 1 else 0)
    return value


class Parser:
    def __init__(self):
        self.buffer = bytearray()
        self.bad = 0
        self.button_mask = 0
        self.button_packets = 0

    def feed(self, data):
        self.buffer.extend(data)
        frames = []
        while len(self.buffer) >= 4:
            i = self.buffer.find(b'\x55')
            if i < 0:
                self.buffer.clear()
                break
            del self.buffer[:i]
            if len(self.buffer) < 4:
                break
            size = int.from_bytes(self.buffer[1:3], 'little') & 0x3FF
            if size < 13 or size > 1023 or crc8(self.buffer[:3]) != self.buffer[3]:
                self.bad += 1
                del self.buffer[0]
                continue
            if len(self.buffer) < size:
                # A valid telemetry header after an incomplete frame can resync.
                next_header = self.buffer.find(b'\x55\x26\x04\xd1', 1)
                if next_header >= 0:
                    del self.buffer[:next_header]
                    self.bad += 1
                    continue
                break
            packet = bytes(self.buffer[:size])
            if crc16(packet[:-2]) != int.from_bytes(packet[-2:], 'little'):
                self.bad += 1
                del self.buffer[0]
                continue
            del self.buffer[:size]
            if size == 58 and packet[9:11] == b'\x06\x27':
                self.button_mask = int.from_bytes(packet[28:30], 'big')
                self.button_packets += 1
            if size == 38 and packet[9:11] == b'\x06\x01':
                raw = [int.from_bytes(packet[j:j+2], 'little') for j in (22, 19, 13, 16, 25)]
                if all(364 <= value <= 1684 for value in raw):
                    frames.append(raw)
                else:
                    self.bad += 1
        if len(self.buffer) > 2048:
            self.buffer.clear()
            self.bad += 1
        return frames


def normalize(raw, button_mask=0):
    # Browser convention: X right positive; Y down positive.
    lx, ly, rx, ry, dial = [(value - 1024) / 660 for value in raw]
    buttons = [False] * 10
    buttons[0] = bool(button_mask & 0x0060)  # Physical shutter button.
    buttons[1] = bool(button_mask & 0x0002)  # Physical Fn button.
    buttons[2] = bool(button_mask & 0x0004)  # Photo/video switch button.
    buttons[3] = bool(button_mask & 0x0080)  # Return-to-home button.
    return [lx, -ly, rx, -ry], buttons


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', help='Optional explicit DJI protocol COM port')
    ap.add_argument('--udp-port', type=int, default=4174)
    ap.add_argument('--duration', type=float, default=0, help='Stop after N seconds (diagnostics)')
    args = ap.parse_args()
    try:
        import serial
        from serial.tools import list_ports
    except ImportError:
        print('Missing pyserial. Run: python -m pip install -r tools/requirements.txt', flush=True)
        return 2

    udp = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    link = None
    parser = Parser()
    started = time.monotonic()
    last_valid = last_publish = last_poll = last_log = 0
    last_button_poll = last_button_valid = 0
    retry_at = 0
    packets = 0
    rate_base = (started, 0)
    rate = 0
    current = None
    port_name = ''
    message = 'Searching for DJI protocol COM port'
    was_connected = False
    minimum = [9999] * 5
    maximum = [0] * 5

    def publish(connected, detail):
        button_age=(time.monotonic()-last_button_valid)*1000 if last_button_valid else None
        mask=parser.button_mask if button_age is not None and button_age<400 else 0
        axes, buttons = normalize(current,mask) if connected and current else ([0] * 4, [False] * 10)
        dial=(current[4]-1024)/660 if connected and current else 0
        payload = dict(connected=connected, axes=axes, buttons=buttons,dial=dial,
                       buttonPackets=parser.button_packets,buttonMask=mask,
                       buttonAgeMs=round(button_age) if button_age is not None else None,
                       serialOpen=link is not None,
                       telemetryAgeMs=round((time.monotonic()-last_valid)*1000) if last_valid else None,
                       source='dji-serial', port=port_name, message=detail,
                       raw=current if connected else [], packets=packets,
                       rate=rate, invalid=parser.bad)
        udp.sendto(json.dumps(payload).encode(), ('127.0.0.1', args.udp_port))

    print('DJI serial bridge -> 127.0.0.1:%s (Ctrl+C to stop)' % args.udp_port, flush=True)
    try:
        while not args.duration or time.monotonic() - started < args.duration:
            now = time.monotonic()
            if link is None and now >= retry_at:
                try:
                    candidates = [p.device for p in list_ports.comports()
                                  if 'vcom' in p.description.lower()
                                  and 'protocol' in p.description.lower()]
                    port_name = args.port or (candidates[0] if candidates else '')
                    if port_name:
                        link = serial.Serial(port_name, baudrate=9600, timeout=0.02, write_timeout=0.2)
                        link.reset_input_buffer()
                        parser = Parser()
                        last_valid = 0
                        last_poll = 0
                        last_button_poll = last_button_valid = 0
                        message = 'Port open; waiting for valid stick packets'
                    else:
                        message = 'DJI protocol COM port not found; connect bottom USB-C and power on'
                except (serial.SerialException, OSError) as error:
                    message = 'Cannot open %s: %s. Close DJI Assistant 2 / other bridge.' % (port_name, error)
                    link = None
                retry_at = now + 1.5

            if link is not None:
                try:
                    if now - last_poll >= 0.01:
                        link.write(POLL)
                        last_poll = now
                    if now-last_button_poll >= 0.06:
                        link.write(BUTTON_POLL)
                        last_button_poll=now
                    button_count=parser.button_packets
                    frames = parser.feed(link.read(min(4096, max(1, link.in_waiting))))
                    if parser.button_packets!=button_count:
                        last_button_valid=time.monotonic()
                    if frames:
                        current = frames[-1]
                        packets += len(frames)
                        last_valid = time.monotonic()
                        minimum = [min(a, b) for a, b in zip(minimum, current)]
                        maximum = [max(a, b) for a, b in zip(maximum, current)]
                        message = 'Receiving CRC-verified DJI stick telemetry'
                    elif now - last_valid > TIMEOUT:
                        message = 'No fresh stick telemetry; controls neutralized'
                except (serial.SerialException, OSError) as error:
                    message = 'Serial disconnected: %s' % error
                    link.close()
                    link = None
                    last_valid = 0
                    retry_at = now + 1

            now = time.monotonic()
            connected = link is not None and now - last_valid < TIMEOUT
            if now - rate_base[0] >= 1:
                rate = round((packets - rate_base[1]) / (now - rate_base[0]), 1)
                rate_base = (now, packets)
            if now - last_publish >= 0.02:
                publish(connected, message)
                last_publish = now
            if connected != was_connected or now - last_log > 5:
                print(json.dumps(dict(connected=connected, port=port_name, packets=packets,
                                      rate=rate, raw=current if connected else [],
                                      invalid=parser.bad, message=message)), flush=True)
                was_connected = connected
                last_log = now
            if link is None:
                time.sleep(0.02)
    except KeyboardInterrupt:
        pass
    finally:
        publish(False, 'DJI serial bridge stopped')
        if link is not None:
            link.close()
        udp.close()
        print(json.dumps(dict(summary=True, packets=packets, minimum=minimum,
                              maximum=maximum, last=current)), flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
