# Third-party code in this repository

| File | What it is | Licence | Source |
| --- | --- | --- | --- |
| `js/three.min.js` | three.js r128 | MIT, Copyright 2010-2021 Three.js Authors | https://github.com/mrdoob/three.js |
| `js/lib/mediabunny.js` | mediabunny 1.66.7, unmodified | [MPL 2.0](mediabunny-MPL-2.0.txt) | https://github.com/Vanilagy/mediabunny |
| `js/lib/mediabunny-aac-encoder.js` | @mediabunny/aac-encoder 1.66.7, unmodified | [MPL 2.0](mediabunny-MPL-2.0.txt) | https://github.com/Vanilagy/mediabunny/tree/main/packages/aac-encoder |
| inside `js/lib/mediabunny-aac-encoder.js` | FFmpeg's AAC encoder, compiled to WebAssembly from unmodified FFmpeg commit 60a2818f76dcd1fee3155b1791304af104a0fc1b | [LGPL 2.1 or later](ffmpeg/) | https://github.com/FFmpeg/FFmpeg/commit/60a2818f76dcd1fee3155b1791304af104a0fc1b |

How to rebuild the encoder with a changed FFmpeg is described in the README of the `aac-encoder` package.
