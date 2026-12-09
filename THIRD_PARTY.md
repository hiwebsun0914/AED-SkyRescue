# DJI serial protocol reference

The DJI RC-N1/N1C telemetry request and channel offsets were identified from:
https://github.com/ramysaady/dji-rc-simulator-bridge/blob/main/dji_bridge.py

Author/account: ramysaady. Reviewed 2026-11-02.

This project uses an independently written serial parser and UDP bridge. It does
not redistribute the upstream executable, dashboard, vgamepad implementation, or
Python source. The upstream README states MIT but no LICENSE file was visible in
the repository file listing at review time. Preserve this provenance note.

The local implementation verifies DJI header CRC8 and frame CRC16, validates
telemetry command and channel bounds, and zeroes controls after telemetry expires.
Only a telemetry query is sent to the controller; no aircraft commands are sent.

Python dependency: pyserial, https://github.com/pyserial/pyserial (BSD license).


Extended RC button protocol facts (command 06/27, 58-byte response, bitmask at bytes 28:30 big-endian) were cross-checked against:
- https://github.com/Samukashvili/RC-N1_ControllerBridge/blob/main/src/rcn1_bridge/protocol.py
- https://github.com/iTzFrancesco/dji-rcn1c-flight-deck/blob/main/rcn1c_protocol.py

The local implementation was independently extended and verified on the user's RC-N1C. No upstream application or executable is bundled.

School logo: user-supplied original file D:\大三下\学生会工作\白色logo.png (copied unchanged).

Earth imagery: bundled Cesium Natural Earth II tiles provide the offline base.
Online imagery uses Esri World Imagery via
https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer .
Cesium's ArcGIS provider retains service attribution in its credit UI.
Online tiles are requested at runtime and are not redistributed in the source ZIP.

Optional offline GLB build tools: glTF Transform 4.5.1 (MIT,
https://gltf-transform.dev/) and draco3dgltf 1.5.9 (Apache-2.0,
https://github.com/google/draco). Generated derivatives preserve triangles and
active animations; original user-supplied models remain in place.
