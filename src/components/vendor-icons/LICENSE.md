# Vendor marks

The SVG components in this directory are copied unmodified from
[`@lobehub/icons`](https://github.com/lobehub/lobe-icons) v6.21.0
(MIT licence, © LobeHub), one file per vendor:

```
src/components/vendor-icons/<Vendor>/style.mjs
src/components/vendor-icons/<Vendor>/components/{Color,Mono}.mjs
```

Only the files actually rendered by `VendorIcon.jsx` are vendored. The
package itself is not a dependency, because its root entry pulls in
`@lobehub/ui`, which requires React 19 while this app runs React 18.

Two liberties taken while copying: the trailing `//# sourceMappingURL=` comments
are stripped, and `hooks/useFillId.mjs` has es-toolkit's `kebabCase` inlined so
the icons need nothing beyond React.

To refresh: reinstall the package and copy the same files again. The set covers
every `vendor_category` the key-group cards can show — the last five
(WorkBuddy, Meta, XiaomiMiMo, Hunyuan, Mistral) were added for that, using
`Color` where the package has it and `Mono` where the mark is monochrome by
design (XiaomiMiMo).

MIT License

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
