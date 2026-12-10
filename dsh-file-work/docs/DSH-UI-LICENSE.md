# DeepSeek Harness UI excerpts

The editor toolbar adapts the compact styling from `OpenTargetButton.module.css` and `TextPreview.module.css` and reproduces the regular Save, Edit, and Chevron Down SVG artwork from the DeepSeek Harness 0.2.2-rc.5 web frontend. These portions are distributed under the following license.

0.1.7 also adapts the preview header and FileTree row styles, the Components row layout, and the StateDot CSS from DSH 0.2.2-rc.5. The regular wrap/nowrap, refresh, close, chevron, folder and trash artwork and the file-type classifier and tiles are from `dsh-web-frontend/dist/assets/index-Ciz7DZxv.js` in the shipped Desktop app; colors and StateDot are from `index-CSAdOBx6.css`. The code uses local copies, not private Client imports. The stock left chevron represents Restore with an explicit localized action name.

The shared destination picker reproduces `IconFolderOpenRegular` (`folder-open`) and `IconFolderCloseRegular` (`folder-close`) SVGs from the same shipped JavaScript asset. Its selected folder follows `Rows.tsx` / `Rows.module.css`; the compact path follows `._path_1kiio_3` in the shipped CSS, including right alignment when clipped and the conditional 28px mask. The shared dialog retains the earlier rc.5 Modal and Button styles.

MIT License

Copyright (c) 2026 DeepSeek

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
