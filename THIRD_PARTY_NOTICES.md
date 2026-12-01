# Third-party notices

## ggwave

Georgi Gerganov's [ggwave](https://github.com/ggerganov/ggwave) provides acoustic modulation, demodulation and modem error correction. GhostSignal pins the author's [npm distribution](https://www.npmjs.com/~ggerganov) to `ggwave@0.4.0`. Obtain the original artifact with `npm pack ggwave@0.4.0` or install it through the project manifest. The upstream Emscripten build embeds WebAssembly in the generated JavaScript for its single-file distribution. Vite bundles the package locally. GhostSignal includes no copied demo or modified modem code. See the [upstream build configuration](https://github.com/ggerganov/ggwave/blob/master/bindings/javascript/CMakeLists.txt).

MIT License

Copyright (c) 2020 Georgi Gerganov

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Other runtime dependencies

[React and React DOM](https://github.com/facebook/react/blob/main/LICENSE) are distributed under MIT. [Lucide](https://github.com/lucide-icons/lucide/blob/main/LICENSE) is distributed under ISC with some icons derived from MIT-licensed Feather. See the license files shipped with the npm packages.
