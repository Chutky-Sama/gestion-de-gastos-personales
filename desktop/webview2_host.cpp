#define WIN32_LEAN_AND_MEAN
#define UNICODE
#define _UNICODE
#define _CRT_SECURE_NO_WARNINGS

#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <objbase.h>
#include <stdint.h>
#include <stdio.h>
#include <wchar.h>
#include <string.h>

#include "webview2_host.h"
#include "vendor/OpenWebView2Loader/Include/WebView2.h"
#include "vendor/OpenWebView2Loader/Source/WebView2Loader.h"

namespace {

const wchar_t* kWindowClassName = L"NeonKakeibo.WebView2.Window";
const GUID kEnvironmentHandlerIid = {
    0x4e8a3389, 0xc9d8, 0x4bd2, {0xb6, 0xb5, 0x12, 0x4f, 0xee, 0x6c, 0xc1, 0x4d}};
const GUID kControllerHandlerIid = {
    0x6c4819f3, 0xc9b7, 0x4260, {0x81, 0x27, 0xc9, 0xf5, 0xbd, 0xe7, 0xf6, 0x8c}};
const GUID kNavigationCompletedHandlerIid = {
    0xd33a35bf, 0x1c49, 0x4f98, {0x93, 0xab, 0x00, 0x6e, 0x05, 0x33, 0xfe, 0x1c}};
const GUID kExecuteScriptCompletedHandlerIid = {
    0x49511172, 0xcc67, 0x4bca, {0x99, 0x23, 0x13, 0x71, 0x12, 0xf4, 0xc4, 0xcc}};

constexpr UINT_PTR kStartupTimerId = 0x4B41;
constexpr UINT kStartupTimerIntervalMs = 300;
constexpr DWORD kServerReadyTimeoutMs = 10000;
constexpr ULONGLONG kPageReadyTimeoutMs = 25000;

HWND g_window = nullptr;
ICoreWebView2Controller* g_controller = nullptr;
ICoreWebView2* g_webView = nullptr;
HANDLE g_startupEvent = nullptr;
CRITICAL_SECTION g_startupEventLock;
DWORD g_startupThreadId = 0;
volatile LONG g_startupSignaled = 0;
volatile LONG g_startupSucceeded = 0;
volatile LONG g_startupCancelled = 0;
volatile LONG g_navigationCompleted = 0;
volatile LONG g_domCheckInFlight = 0;
volatile LONG g_navigationEventRegistered = 0;
EventRegistrationToken g_navigationToken = {};
ULONGLONG g_pageReadyStartedTick = 0;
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

bool probe_local_app(unsigned short port) {
  SOCKET client = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
  if (client == INVALID_SOCKET) return false;

  DWORD timeoutMs = 1200;
  setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, (const char*)&timeoutMs, sizeof(timeoutMs));
  setsockopt(client, SOL_SOCKET, SO_SNDTIMEO, (const char*)&timeoutMs, sizeof(timeoutMs));

  sockaddr_in address = {};
  address.sin_family = AF_INET;
  address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  address.sin_port = htons(port);
  if (connect(client, (const sockaddr*)&address, sizeof(address)) == SOCKET_ERROR) {
    closesocket(client);
    return false;
  }

  char request[192];
  int requestLength = snprintf(
      request,
      sizeof(request),
      "GET / HTTP/1.1\r\nHost: 127.0.0.1:%u\r\nConnection: close\r\n\r\n",
      (unsigned int)port);
  if (requestLength <= 0) {
    closesocket(client);
    return false;
  }
  int requestSent = 0;
  while (requestSent < requestLength) {
    int sent = send(client, request + requestSent, requestLength - requestSent, 0);
    if (sent <= 0) {
      closesocket(client);
      return false;
    }
    requestSent += sent;
  }

  char response[4096] = {0};
  size_t total = 0;
  while (total < sizeof(response) - 1) {
    int received = recv(client, response + total, (int)(sizeof(response) - total - 1), 0);
    if (received <= 0) break;
    total += (size_t)received;
    response[total] = '\0';
    if (strstr(response, "\r\n\r\n") && strstr(response, "id=\"root\"")) break;
  }
  closesocket(client);

  return total > 0 && strstr(response, "HTTP/1.1 200 OK") && strstr(response, "id=\"root\"");
}

bool wait_for_local_app(unsigned short port) {
  WSADATA winsockData;
  if (WSAStartup(MAKEWORD(2, 2), &winsockData) != 0) return false;

  const ULONGLONG deadline = GetTickCount64() + kServerReadyTimeoutMs;
  bool ready = false;
  while (GetTickCount64() < deadline &&
         InterlockedCompareExchange(&g_startupCancelled, 0, 0) == 0) {
    if (probe_local_app(port)) {
      ready = true;
      break;
    }
    Sleep(180);
  }

  WSACleanup();
  return ready;
}

void set_controller_bounds() {
  if (!g_window || !g_controller) return;
  RECT bounds = {};
  GetClientRect(g_window, &bounds);
  g_controller->put_Bounds(bounds);
}

void release_webview() {
  if (g_webView && InterlockedCompareExchange(&g_navigationEventRegistered, 0, 0) != 0) {
    g_webView->remove_NavigationCompleted(g_navigationToken);
    InterlockedExchange(&g_navigationEventRegistered, 0);
  }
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
  if (InterlockedCompareExchange(&g_startupSucceeded, 0, 0) != 0) return;
  InterlockedExchange(&g_startupCancelled, 1);
  signal_startup(FALSE);
  if (g_window && IsWindow(g_window)) DestroyWindow(g_window);
}

void complete_startup() {
  if (InterlockedCompareExchange(&g_startupCancelled, 0, 0) != 0 ||
      InterlockedCompareExchange(&g_startupSucceeded, 0, 0) != 0) {
    return;
  }
  if (!g_window || !IsWindow(g_window) || !g_controller ||
      FAILED(g_controller->put_IsVisible(TRUE))) {
    fail_startup();
    return;
  }

  KillTimer(g_window, kStartupTimerId);
  ShowWindow(g_window, SW_SHOWMAXIMIZED);
  UpdateWindow(g_window);
  SetForegroundWindow(g_window);
  signal_startup(TRUE);
}

void request_dom_ready_check();

class ExecuteScriptCompletedHandler final
    : public ICoreWebView2ExecuteScriptCompletedHandler {
 public:
  HRESULT STDMETHODCALLTYPE QueryInterface(REFIID iid, void** object) override {
    if (!object) return E_POINTER;
    *object = nullptr;
    if (IsEqualIID(iid, IID_IUnknown) || IsEqualIID(iid, kExecuteScriptCompletedHandlerIid)) {
      *object = static_cast<ICoreWebView2ExecuteScriptCompletedHandler*>(this);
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

  HRESULT STDMETHODCALLTYPE Invoke(HRESULT errorCode, LPCWSTR resultJson) override {
    InterlockedExchange(&g_domCheckInFlight, 0);
    if (InterlockedCompareExchange(&g_startupCancelled, 0, 0) != 0) return S_OK;
    if (FAILED(errorCode)) {
      fail_startup();
    } else if (resultJson && wcscmp(resultJson, L"true") == 0) {
      complete_startup();
    }
    // A false result simply means React has not mounted yet; the startup timer retries.
    return S_OK;
  }

 private:
  volatile LONG references_ = 1;
};

void request_dom_ready_check() {
  if (!g_webView || !g_window ||
      InterlockedCompareExchange(&g_navigationCompleted, 0, 0) == 0 ||
      InterlockedCompareExchange(&g_startupCancelled, 0, 0) != 0 ||
      InterlockedCompareExchange(&g_domCheckInFlight, 1, 0) != 0) {
    return;
  }

  static const wchar_t script[] =
      L"(function(){var root=document.getElementById('root');"
      L"return !!(root && root.childElementCount > 0);})()";
  auto* handler = new ExecuteScriptCompletedHandler();
  HRESULT hr = g_webView->ExecuteScript(script, handler);
  handler->Release();
  if (FAILED(hr)) {
    InterlockedExchange(&g_domCheckInFlight, 0);
    fail_startup();
  }
}

class NavigationCompletedHandler final
    : public ICoreWebView2NavigationCompletedEventHandler {
 public:
  HRESULT STDMETHODCALLTYPE QueryInterface(REFIID iid, void** object) override {
    if (!object) return E_POINTER;
    *object = nullptr;
    if (IsEqualIID(iid, IID_IUnknown) || IsEqualIID(iid, kNavigationCompletedHandlerIid)) {
      *object = static_cast<ICoreWebView2NavigationCompletedEventHandler*>(this);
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
      ICoreWebView2* sender,
      ICoreWebView2NavigationCompletedEventArgs* args) override {
    (void)sender;
    if (InterlockedCompareExchange(&g_startupCancelled, 0, 0) != 0 || !args) return S_OK;

    BOOL succeeded = FALSE;
    HRESULT hr = args->get_IsSuccess(&succeeded);
    if (FAILED(hr) || !succeeded) {
      fail_startup();
      return S_OK;
    }

    InterlockedExchange(&g_navigationCompleted, 1);
    request_dom_ready_check();
    return S_OK;
  }

 private:
  volatile LONG references_ = 1;
};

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
    hr = g_controller->put_IsVisible(FALSE);
    if (FAILED(hr)) {
      release_webview();
      fail_startup();
      return S_OK;
    }

    auto* navigationHandler = new NavigationCompletedHandler();
    hr = g_webView->add_NavigationCompleted(navigationHandler, &g_navigationToken);
    navigationHandler->Release();
    if (FAILED(hr)) {
      release_webview();
      fail_startup();
      return S_OK;
    }
    InterlockedExchange(&g_navigationEventRegistered, 1);

    g_pageReadyStartedTick = GetTickCount64();
    if (!SetTimer(g_window, kStartupTimerId, kStartupTimerIntervalMs, nullptr)) {
      fail_startup();
      return S_OK;
    }
    hr = g_webView->Navigate(g_appUrl);
    if (FAILED(hr)) {
      fail_startup();
      return S_OK;
    }

    // Keep WebView2 hidden behind the native loading screen until the app is mounted.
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
    case WM_TIMER:
      if (wParam == kStartupTimerId) {
        if (GetTickCount64() - g_pageReadyStartedTick > kPageReadyTimeoutMs) {
          fail_startup();
        } else {
          request_dom_ready_check();
        }
        return 0;
      }
      break;
    case WM_ERASEBKGND: {
      RECT client = {};
      GetClientRect(hwnd, &client);
      FillRect(reinterpret_cast<HDC>(wParam), &client, GetSysColorBrush(COLOR_WINDOW));
      return 1;
    }
    case WM_PAINT: {
      PAINTSTRUCT paint = {};
      HDC dc = BeginPaint(hwnd, &paint);
      RECT client = {};
      GetClientRect(hwnd, &client);
      FillRect(dc, &client, GetSysColorBrush(COLOR_WINDOW));
      if (InterlockedCompareExchange(&g_startupSucceeded, 0, 0) == 0) {
        SetBkMode(dc, TRANSPARENT);
        SetTextColor(dc, GetSysColor(COLOR_WINDOWTEXT));
        HFONT font = static_cast<HFONT>(GetStockObject(DEFAULT_GUI_FONT));
        HGDIOBJ previousFont = SelectObject(dc, font);
        RECT title = client;
        title.top = (client.bottom - client.top) / 2 - 28;
        title.bottom = title.top + 36;
        DrawTextW(dc, L"Neon Kakeibo", -1, &title, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        RECT status = client;
        status.top = title.bottom + 8;
        DrawTextW(dc, L"Preparando la interfaz...", -1, &status, DT_CENTER | DT_TOP | DT_SINGLELINE);
        if (previousFont) SelectObject(dc, previousFont);
      }
      EndPaint(hwnd, &paint);
      return 0;
    }
    case WM_CLOSE:
      if (InterlockedCompareExchange(&g_startupSucceeded, 0, 0) == 0) {
        fail_startup();
      } else {
        DestroyWindow(hwnd);
      }
      return 0;
    case WM_DESTROY:
      KillTimer(hwnd, kStartupTimerId);
      if (InterlockedCompareExchange(&g_startupSucceeded, 0, 0) == 0) {
        InterlockedExchange(&g_startupCancelled, 1);
      }
      release_webview();
      if (InterlockedCompareExchange(&g_startupSucceeded, 0, 0) != 0) {
        neon_notify_native_window_closed();
      }
      g_window = nullptr;
      PostQuitMessage(0);
      return 0;
    default:
      return DefWindowProcW(hwnd, message, wParam, lParam);
  }
  return DefWindowProcW(hwnd, message, wParam, lParam);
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
  if (!g_window) {
    CoUninitialize();
    signal_startup(FALSE);
    return 1;
  }

  // Show a native loading screen immediately so startup never looks like a hung process.
  ShowWindow(g_window, SW_SHOWMAXIMIZED);
  UpdateWindow(g_window);
  if (!prepare_user_data_folder() || !wait_for_local_app(port)) {
    fail_startup();
    CoUninitialize();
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
  InterlockedExchange(&g_navigationCompleted, 0);
  InterlockedExchange(&g_domCheckInFlight, 0);
  InterlockedExchange(&g_navigationEventRegistered, 0);
  g_navigationToken.value = 0;
  g_pageReadyStartedTick = 0;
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

  DWORD waitResult = WaitForSingleObject(g_startupEvent, 45000);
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
