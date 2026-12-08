import importlib.util
import pathlib
import unittest
import contextlib
import io
import json
import socket
import sys
import time
from types import SimpleNamespace
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('bridge', pathlib.Path(__file__).parents[1] / 'tools/dji_serial_bridge.py')
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)
# Actual centered telemetry captured from the user's COM4, 2026-11-02.
CENTER = bytes.fromhex('552604d10e0aeb348006010000000400000400000400000400000400000400000400000484e5')


class SerialBridgeTest(unittest.TestCase):
    def test_real_frame_crc_and_center(self):
        self.assertEqual(bridge.crc8(CENTER[:3]), CENTER[3])
        self.assertEqual(bridge.crc16(CENTER[:-2]), int.from_bytes(CENTER[-2:], 'little'))
        self.assertEqual(bridge.Parser().feed(CENTER), [[1024]*5])

    def test_fragmented_frames_and_noise(self):
        parser = bridge.Parser()
        self.assertEqual(parser.feed(b'noise'+CENTER[:7]), [])
        self.assertEqual(parser.feed(CENTER[7:]+CENTER), [[1024]*5]*2)

    def test_bad_crc_rejected_and_next_frame_recovers(self):
        packet = bytearray(CENTER)
        packet[15] ^= 1
        parser = bridge.Parser()
        self.assertEqual(parser.feed(bytes(packet)+CENTER), [[1024]*5])
        self.assertGreater(parser.bad, 0)

    def test_wrong_command_and_out_of_range_axes_rejected(self):
        for index, value in ((9,7),(14,0),(14,0xff)):
            packet = bytearray(CENTER)
            packet[index] = value
            packet[-2:] = bridge.crc16(packet[:-2]).to_bytes(2,'little')
            self.assertEqual(bridge.Parser().feed(packet), [])

    def test_normalization_preserves_browser_mode2_signs(self):
        axes, buttons = bridge.normalize([1684,1684,364,364,364],0x60)
        self.assertEqual(axes,[1,-1,-1,1])
        self.assertTrue(buttons[0])
        self.assertFalse(buttons[9])
        axes, buttons = bridge.normalize([1024]*5)
        self.assertEqual(axes,[0,0,0,0])
        self.assertFalse(any(buttons))

    def test_physical_buttons_use_extended_frame_and_wheel_is_not_a_button(self):
        # Real Fn response captured from this controller.
        packet=bytes.fromhex('553a0470060aeb3480062700200000004708c807fb079d07140800001002240000000000000000000000000000000000000000000000000091d6')
        parser=bridge.Parser()
        self.assertEqual(parser.feed(packet[:20]),[])
        self.assertEqual(parser.feed(packet[20:]),[])
        self.assertEqual(parser.button_mask,0x1002)
        self.assertEqual(parser.button_packets,1)
        self.assertTrue(bridge.normalize([1024]*5,parser.button_mask)[1][1])
        for dial in [364,1684]:
            self.assertFalse(any(bridge.normalize([1024]*4+[dial])[1]))
        damaged=bytearray(packet);damaged[28]^=1
        parser.feed(damaged)
        self.assertEqual(parser.button_packets,1)

    def test_silent_but_open_serial_neutralizes_after_timeout(self):
        import serial
        from serial.tools import list_ports

        class SilentAfterFirstFrame:
            in_waiting = 0
            def __init__(self, *args, **kwargs):
                self.first = True
            def reset_input_buffer(self): pass
            def write(self, data): pass
            def close(self): pass
            def read(self, size):
                if self.first:
                    self.first = False
                    packet=bytearray(CENTER)
                    packet[25:27]=(1684).to_bytes(2,'little')
                    packet[-2:]=bridge.crc16(packet[:-2]).to_bytes(2,'little')
                    return bytes(packet)
                time.sleep(0.01)
                return b''

        with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as receiver:
            receiver.bind(('127.0.0.1',0))
            receiver.settimeout(0.05)
            argv = ['bridge','--duration','0.8','--udp-port',str(receiver.getsockname()[1])]
            with patch.object(sys,'argv',argv), patch.object(serial,'Serial',SilentAfterFirstFrame), patch.object(list_ports,'comports',return_value=[SimpleNamespace(device='TEST',description='DJI USB VCOM For Protocol')]),contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(bridge.main(),0)
            received=[]
            while True:
                try: received.append(json.loads(receiver.recv(8192)))
                except socket.timeout: break
            self.assertTrue(any(p['connected'] for p in received))
            self.assertTrue(any(p['connected'] and p['dial']==1 for p in received))
            stale=[p for p in received if 'No fresh' in p['message']]
            self.assertTrue(stale)
            self.assertTrue(all(not p['connected'] and p['axes']==[0]*4 and p['dial']==0 and not any(p['buttons']) for p in stale))


if __name__ == '__main__':
    unittest.main()
