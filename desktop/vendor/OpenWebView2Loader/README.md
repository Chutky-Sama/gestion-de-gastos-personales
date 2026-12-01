# OpenWebView2Loader (vendored source)

This folder vendors the WebView2 loader implementation from
[`jchv/OpenWebView2Loader`](https://github.com/jchv/OpenWebView2Loader), pinned at
commit `fb3a1687029b986b235dc64d98b395d0cd581494`.

The loader source is compiled into `NeonKakeibo.exe`, so the desktop build does
not require shipping a separate `WebView2Loader.dll`. The Microsoft WebView2
runtime itself is provided by Windows / Microsoft Edge and must be installed.

- Loader source license: `LICENSE.md` (ISC).
- WebView2 SDK header license: `Include/LICENSE.txt` (Microsoft permissive license).
- Upstream notes that this is an open-source reimplementation; it is not the
  official Microsoft loader. Neon Kakeibo keeps the browser-window fallback if
  WebView2 initialization is unavailable.
