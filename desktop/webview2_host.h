#pragma once

#ifdef __cplusplus
extern "C" {
#endif

void* neon_launch_webview2_window(unsigned short port);
void neon_notify_native_window_closed(void);
const wchar_t* neon_get_data_dir(void);

#ifdef __cplusplus
}
#endif
