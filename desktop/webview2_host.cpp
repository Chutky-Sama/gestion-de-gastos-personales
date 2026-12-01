#define WIN32_LEAN_AND_MEAN
#define UNICODE
#define _UNICODE
#define _CRT_SECURE_NO_WARNINGS

#include <windows.h>
#include <shellapi.h>
#include <objbase.h>
#include <stdint.h>
#include <stdio.h>
#include <wchar.h>

#include "webview2_host.h"
#include "vendor/OpenWebView2Loader/Include/WebView2.h"
#include "vendor/OpenWebView2Loader/Source/WebView2Loader.h"

namespace {

const wchar_t* kWindowClassName = L"NeonKakeibo.WebView2.Window";
const GUID kEnvironmentHandlerIid = {
    0x4e8a3389, 0xc9d8, 0x4bd2, {0xb6, 0xb5, 0x12, 0x4f, 0xee, 0x6c, 0xc1, 0x4d}};
const GUID kControllerHandlerIid = {
    0x6c4819f3, 0xc9b7, 0x4260, {0x81, 0x27, 0xc9, 0xf5, 0xbd, 0xe7, 0xf6, 0x8c}};

HWND g_window = nullptr;
ICoreWebView2Controller* g_controller = nullptr;
ICoreWebView2* g_webView = nullptr;
HANDLE g_startupEvent = nullptr;
CRITICAL_SECTION g_startupEventLock;
DWORD g_startupThreadId = 0;
volatile LONG g_startupSignaled = 0;
volatile LONG g_startupSucceeded = 0;
volatile LONG g_startupCancelled = 0;
wchar_t g_appUrl[128] = {0};
wchar_t g_userDataFolder[MAX_PATH * 2] = {0};

void signal_startup(BOOL success) {
  if (success && InterlockedCompareExchange(&g_startupCancelled, 0, 0) != 0) {
    success = FALSE;
  }
  if (InterlockedCompareExchange(&g_startupSignaled, 1, 0) != 0) return;
  InterlockedExchange(&g_startupSucceeded, success ? 1 : 0);
  EnterCriticalSection(&g_startupEventLock);
  if (g_startupEvent) SetEvent(g_startupEvent);
  LeaveCriticalSection(&g_startupEventLock);
}

void set_controller_bounds() {
  if (!g_window || !g_controller) return;
  RECT bounds = {};
  GetClientRect(g_window, &bounds);
  g_controller->put_Bounds(bounds);
}

void release_webview() {
  if (g_controller) {
    g_controller->Close();
    g_controller->Release();
    g_controller = nullptr;
  }
  if (g_webView) {
    g_webView->Release();
    g_webView = nullptr;
  }
}

void fail_startup() {
  signal_startup(FALSE);
  if (g_window && IsWindow(g_window)) DestroyWindow(g_window);
}

class ControllerCompletedHandler final
    : public ICoreWebView2CreateCoreWebView2ControllerCompletedHandler {
 public:
  HRESULT STDMETHODCALLTYPE QueryInterface(REFIID iid, void** object) override {
    if (!object) return E_POINTER;
    *object = nullptr;
    if (IsEqualIID(iid, IID_IUnknown) || IsEqualIID(iid, kControllerHandlerIid)) {
      *object = static_cast<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler*>(this);
      AddRef();
      return S_OK;
    }
    return E_NOINTERFACE;
  }

  ULONG STDMETHODCALLTYPE AddRef() override {
    return static_cast<ULONG>(InterlockedIncrement(&references_));
  }

  ULONG STDMETHODCALLTYPE Release() override {
    ULONG remaining = static_cast<ULONG>(InterlockedDecrement(&references_));
    if (remaining == 0) delete this;
    return remaining;
  }

  HRESULT STDMETHODCALLTYPE Invoke(
      HRESULT result,
      ICoreWebView2Controller* createdController) override {
    if (InterlockedCompareExchange(&g_startupCancelled, 0, 0) != 0 ||
        FAILED(result) || !createdController || !g_window) {
      if (createdController) createdController->Release();
      fail_startup();
      return S_OK;
    }

    g_controller = createdController;
    HRESULT hr = g_controller->get_CoreWebView2(&g_webView);
    if (FAILED(hr) || !g_webView) {
      release_webview();
      fail_startup();
      return S_OK;
    }

    set_controller_bounds();
    hr = g_controller->put_IsVisible(TRUE);
    if (FAILED(hr)) {
      release_webview();
      fail_startup();
      return S_OK;
    }

    hr = g_webView->Navigate(g_appUrl);
    if (FAILED(hr) || InterlockedCompareExchange(&g_startupCancelled, 0, 0) != 0) {
      release_webview();
      fail_startup();
      return S_OK;
    }

    ShowWindow(g_window, SW_SHOWMAXIMIZED);
    UpdateWindow(g_window);
    SetForegroundWindow(g_window);
    signal_startup(TRUE);
    return S_OK;
  }

 private:
  volatile LONG references_ = 1;
};

class EnvironmentCompletedHandler final
    : public ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler {
 public:
  HRESULT STDMETHODCALLTYPE QueryInterface(REFIID iid, void** object) override {
    if (!object) return E_POINTER;
    *object = nullptr;
    if (IsEqualIID(iid, IID_IUnknown) || IsEqualIID(iid, kEnvironmentHandlerIid)) {
      *object = static_cast<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler*>(this);
      AddRef();
      return S_OK;
    }
    return E_NOINTERFACE;
  }

  ULONG STDMETHODCALLTYPE AddRef() override {
    return static_cast<ULONG>(InterlockedIncrement(&references_));
  }

  ULONG STDMETHODCALLTYPE Release() override {
    ULONG remaining = static_cast<ULONG>(InterlockedDecrement(&references_));
    if (remaining == 0) delete this;
    return remaining;
  }

  HRESULT STDMETHODCALLTYPE Invoke(
      HRESULT result,
      ICoreWebView2Environment* createdEnvironment) override {
    if (InterlockedCompareExchange(&g_startupCancelled, 0, 0) != 0 ||
        FAILED(result) || !createdEnvironment || !g_window) {
      fail_startup();
      return S_OK;
    }

    auto* handler = new ControllerCompletedHandler();
    HRESULT hr = createdEnvironment->CreateCoreWebView2Controller(g_window, handler);
    handler->Release();
    if (FAILED(hr)) fail_startup();
    return S_OK;
  }

 private:
  volatile LONG references_ = 1;
};

LRESULT CALLBACK app_window_proc(HWND hwnd, UINT message, WPARAM wParam, LPARAM lParam) {
  switch (message) {
    case WM_SIZE:
      set_controller_bounds();
      return 0;
    case WM_ERASEBKGND: {
      RECT client = {};
      GetClientRect(hwnd, &client);
      FillRect(reinterpret_cast<HDC>(wParam), &client, GetSysColorBrush(COLOR_WINDOW));
      return 1;
    }
    case WM_CLOSE:
      DestroyWindow(hwnd);
      return 0;
    case WM_DESTROY:
      release_webview();
      if (InterlockedCompareExchange(&g_startupSucceeded, 0, 0) != 0) {
        neon_notify_native_window_closed();
      }
      PostQuitMessage(0);
      return 0;
    default:
      return DefWindowProcW(hwnd, message, wParam, lParam);
  }
}

bool prepare_user_data_folder() {
  const wchar_t* dataDirectory = neon_get_data_dir();
  if (!dataDirectory || !dataDirectory[0]) return false;
  _snwprintf(g_userDataFolder, MAX_PATH * 2 - 1, L"%s\\WebView2Profile", dataDirectory);
  g_userDataFolder[MAX_PATH * 2 - 1] = L'\0';
  if (!CreateDirectoryW(g_userDataFolder, nullptr) && GetLastError() != ERROR_ALREADY_EXISTS) {
    return false;
  }
  return true;
}

DWORD WINAPI webview2_window_thread(LPVOID parameter) {
  const unsigned short port = static_cast<unsigned short>(reinterpret_cast<uintptr_t>(parameter));
  HRESULT comResult = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
  if (FAILED(comResult)) {
    signal_startup(FALSE);
    return 1;
  }

  _snwprintf(g_appUrl, _countof(g_appUrl) - 1, L"http://127.0.0.1:%u/", (unsigned int)port);
  g_appUrl[_countof(g_appUrl) - 1] = L'\0';

  HINSTANCE instance = GetModuleHandleW(nullptr);
  WNDCLASSEXW windowClass = {};
  windowClass.cbSize = sizeof(windowClass);
  windowClass.style = CS_HREDRAW | CS_VREDRAW;
  windowClass.lpfnWndProc = app_window_proc;
  windowClass.hInstance = instance;
  windowClass.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(1));
  windowClass.hIconSm = LoadIconW(instance, MAKEINTRESOURCEW(1));
  windowClass.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  windowClass.hbrBackground = GetSysColorBrush(COLOR_WINDOW);
  windowClass.lpszClassName = kWindowClassName;
  if (!RegisterClassExW(&windowClass) && GetLastError() != ERROR_CLASS_ALREADY_EXISTS) {
    CoUninitialize();
    signal_startup(FALSE);
    return 1;
  }

  g_window = CreateWindowExW(
      0,
      kWindowClassName,
      L"Neon Kakeibo",
      WS_OVERLAPPEDWINDOW,
      CW_USEDEFAULT,
      CW_USEDEFAULT,
      1280,
      850,
      nullptr,
      nullptr,
      instance,
      nullptr);
  if (!g_window || !prepare_user_data_folder()) {
    if (g_window) DestroyWindow(g_window);
    CoUninitialize();
    signal_startup(FALSE);
    return 1;
  }

  auto* handler = new EnvironmentCompletedHandler();
  HRESULT hr = CreateCoreWebView2EnvironmentWithOptions(
      nullptr, g_userDataFolder, nullptr, handler);
  handler->Release();
  if (FAILED(hr)) {
    fail_startup();
  }

  MSG message;
  while (GetMessageW(&message, nullptr, 0, 0) > 0) {
    TranslateMessage(&message);
    DispatchMessageW(&message);
  }

  release_webview();
  g_window = nullptr;
  CoUninitialize();
  return 0;
}

}  // namespace

extern "C" void* neon_launch_webview2_window(unsigned short port) {
  InitializeCriticalSection(&g_startupEventLock);
  InterlockedExchange(&g_startupSignaled, 0);
  InterlockedExchange(&g_startupSucceeded, 0);
  InterlockedExchange(&g_startupCancelled, 0);
  g_startupThreadId = 0;
  g_startupEvent = CreateEventW(nullptr, TRUE, FALSE, nullptr);
  if (!g_startupEvent) {
    DeleteCriticalSection(&g_startupEventLock);
    return nullptr;
  }

  HANDLE thread = CreateThread(
      nullptr,
      0,
      webview2_window_thread,
      reinterpret_cast<LPVOID>(static_cast<uintptr_t>(port)),
      0,
      &g_startupThreadId);
  if (!thread) {
    EnterCriticalSection(&g_startupEventLock);
    CloseHandle(g_startupEvent);
    g_startupEvent = nullptr;
    LeaveCriticalSection(&g_startupEventLock);
    DeleteCriticalSection(&g_startupEventLock);
    return nullptr;
  }

  DWORD waitResult = WaitForSingleObject(g_startupEvent, 30000);
  if (waitResult == WAIT_OBJECT_0 &&
      InterlockedCompareExchange(&g_startupSucceeded, 0, 0) != 0) {
    EnterCriticalSection(&g_startupEventLock);
    if (g_startupEvent) {
      CloseHandle(g_startupEvent);
      g_startupEvent = nullptr;
    }
    LeaveCriticalSection(&g_startupEventLock);
    return thread;
  }

  InterlockedExchange(&g_startupCancelled, 1);
  if (waitResult != WAIT_OBJECT_0) {
    if (g_window && IsWindow(g_window)) {
      PostMessageW(g_window, WM_CLOSE, 0, 0);
    } else if (g_startupThreadId) {
      PostThreadMessageW(g_startupThreadId, WM_QUIT, 0, 0);
    }
  }
  EnterCriticalSection(&g_startupEventLock);
  if (g_startupEvent) {
    CloseHandle(g_startupEvent);
    g_startupEvent = nullptr;
  }
  LeaveCriticalSection(&g_startupEventLock);
  CloseHandle(thread);
  return nullptr;
}

