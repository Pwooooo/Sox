#[cfg(all(target_os = "windows", not(debug_assertions)))]
mod imp {
    use std::ffi::c_void;
    use std::mem::{size_of, zeroed};
    use std::ptr::{null, null_mut};
    use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
    use std::sync::OnceLock;
    use std::time::Duration;

    type HMODULE = *mut c_void;
    type HANDLE = *mut c_void;
    type BOOL = i32;
    type NTSTATUS = i32;

    #[repr(C)]
    struct UnicodeString {
        length: u16,
        maximum_length: u16,
        buffer: *const u16,
    }

    #[repr(C)]
    struct LdrDllLoadedNotificationData {
        flags: u32,
        full_dll_name: *const UnicodeString,
        base_dll_name: *const UnicodeString,
        dll_base: *mut c_void,
        size_of_image: u32,
    }

    #[repr(C)]
    struct Guid {
        data1: u32,
        data2: u16,
        data3: u16,
        data4: [u8; 8],
    }

    #[repr(C)]
    struct WinTrustFileInfo {
        cb_struct: u32,
        pcwsz_file_path: *const u16,
        h_file: *mut c_void,
        pg_known_subject: *const Guid,
    }

    #[repr(C)]
    struct WinTrustData {
        cb_struct: u32,
        p_policy_callback_data: *mut c_void,
        p_sip_client_data: *mut c_void,
        dw_ui_choice: u32,
        fdw_revocation_checks: u32,
        dw_union_choice: u32,
        p_file: *mut WinTrustFileInfo,
        dw_state_action: u32,
        h_wvt_state_data: *mut c_void,
        pwsz_url_reference: *const u16,
        dw_prov_flags: u32,
        dw_ui_context: u32,
        p_signature_settings: *mut c_void,
    }

    #[repr(C, align(16))]
    struct Context64 {
        p1_home: u64,
        p2_home: u64,
        p3_home: u64,
        p4_home: u64,
        p5_home: u64,
        p6_home: u64,
        context_flags: u32,
        mx_csr: u32,
        seg_cs: u16,
        seg_ds: u16,
        seg_es: u16,
        seg_fs: u16,
        seg_gs: u16,
        seg_ss: u16,
        eflags: u32,
        dr0: u64,
        dr1: u64,
        dr2: u64,
        dr3: u64,
        dr6: u64,
        dr7: u64,
        _rest: [u8; 1120],
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetCurrentProcess() -> HANDLE;
        fn GetCurrentThread() -> HANDLE;
        fn GetModuleHandleW(lpModuleName: *const u16) -> HMODULE;
        fn GetProcAddress(hModule: HMODULE, lpProcName: *const u8) -> *mut c_void;
        fn IsDebuggerPresent() -> BOOL;
        fn CheckRemoteDebuggerPresent(hProcess: HANDLE, pbDebuggerPresent: *mut BOOL) -> BOOL;
        fn GetThreadContext(hThread: HANDLE, lpContext: *mut Context64) -> BOOL;
        fn QueryPerformanceCounter(lpPerformanceCount: *mut i64) -> BOOL;
        fn QueryPerformanceFrequency(lpFrequency: *mut i64) -> BOOL;
        fn SetProcessMitigationPolicy(
            MitigationPolicy: u32,
            lpBuffer: *const c_void,
            dwLength: usize,
        ) -> BOOL;
        fn TerminateProcess(hProcess: HANDLE, uExitCode: u32) -> BOOL;
        fn GetTickCount64() -> u64;
    }

    #[link(name = "wintrust")]
    unsafe extern "system" {
        fn WinVerifyTrust(hwnd: *mut c_void, pgActionID: *mut Guid, pWVTData: *mut c_void) -> i32;
    }

    static DLL_NOTIFY_COOKIE: OnceLock<usize> = OnceLock::new();
    static WATCHDOG_ACTIVE: AtomicBool = AtomicBool::new(false);
    static WATCHDOG_HEARTBEAT_MS: AtomicU64 = AtomicU64::new(0);

    #[inline(always)]
    fn kill_process() -> ! {
        unsafe {
            TerminateProcess(GetCurrentProcess(), 0xDEAD_C0DE);
        }
        std::process::abort();
    }

    /// Block AppInit_DLLs, WinEvent/IME DLL injection, remote UNC DLLs, and Low-IL DLLs.
    fn apply_process_mitigations() {
        unsafe {
            // ProcessExtensionPointDisablePolicy = 6, flags = 1 (DisableExtensionPoint)
            let ext_flags: u32 = 1;
            let _ = SetProcessMitigationPolicy(
                6,
                &ext_flags as *const u32 as *const c_void,
                size_of::<u32>(),
            );

            // ProcessImageLoadPolicy = 10, flags = 0x3 (NoRemoteImages | NoLowMandatoryLabelImages)
            let img_flags: u32 = 0x3;
            let _ = SetProcessMitigationPolicy(
                10,
                &img_flags as *const u32 as *const c_void,
                size_of::<u32>(),
            );
        }
    }

    fn verify_authenticode(path_utf16_nul: &[u16]) -> bool {
        let mut action = Guid {
            data1: 0x00AA_C56B,
            data2: 0xCD44,
            data3: 0x11D0,
            data4: [0x8C, 0xC2, 0x00, 0xC0, 0x4F, 0xC2, 0x95, 0xEE],
        };
        let mut file_info = WinTrustFileInfo {
            cb_struct: size_of::<WinTrustFileInfo>() as u32,
            pcwsz_file_path: path_utf16_nul.as_ptr(),
            h_file: null_mut(),
            pg_known_subject: null(),
        };
        let mut data = WinTrustData {
            cb_struct: size_of::<WinTrustData>() as u32,
            p_policy_callback_data: null_mut(),
            p_sip_client_data: null_mut(),
            dw_ui_choice: 2,          // WTD_UI_NONE
            fdw_revocation_checks: 0, // WTD_REVOKE_NONE
            dw_union_choice: 1,       // WTD_CHOICE_FILE
            p_file: &mut file_info,
            dw_state_action: 1, // WTD_STATEACTION_VERIFY
            h_wvt_state_data: null_mut(),
            pwsz_url_reference: null(),
            dw_prov_flags: 0x1000, // WTD_CACHE_ONLY_URL_RETRIEVAL
            dw_ui_context: 0,
            p_signature_settings: null_mut(),
        };
        let status = unsafe {
            WinVerifyTrust(
                null_mut(),
                &mut action,
                &mut data as *mut WinTrustData as *mut c_void,
            )
        };
        data.dw_state_action = 2; // WTD_STATEACTION_CLOSE
        unsafe {
            let _ = WinVerifyTrust(
                null_mut(),
                &mut action,
                &mut data as *mut WinTrustData as *mut c_void,
            );
        }
        status == 0
    }

    fn is_trusted_system_path(lower: &str) -> bool {
        lower.contains("\\windows\\system32\\")
            || lower.contains("\\windows\\syswow64\\")
            || lower.contains("\\windows\\winsxs\\")
            || lower.contains("\\microsoft\\edgewebview\\")
            || lower.contains("\\windowsapps\\")
    }

    unsafe extern "system" fn on_dll_notification(
        reason: u32,
        notification_data: *const c_void,
        _context: *mut c_void,
    ) {
        // LDR_DLL_NOTIFICATION_REASON_LOADED = 1
        if reason != 1 || notification_data.is_null() {
            return;
        }
        let data = unsafe { &*(notification_data as *const LdrDllLoadedNotificationData) };
        if data.full_dll_name.is_null() {
            return;
        }
        let ustr = unsafe { &*data.full_dll_name };
        if ustr.buffer.is_null() || ustr.length == 0 {
            return;
        }
        let slice = unsafe { std::slice::from_raw_parts(ustr.buffer, (ustr.length / 2) as usize) };
        let path_str = String::from_utf16_lossy(slice);
        let lower = path_str.to_ascii_lowercase();

        if is_trusted_system_path(&lower) {
            return;
        }

        // Any DLL loaded outside Windows system / WebView2 dirs (e.g. LoadLibrary injection or DLL sideloading)
        // must carry a valid Authenticode signature.
        let mut nul_path = Vec::with_capacity(slice.len() + 1);
        nul_path.extend_from_slice(slice);
        nul_path.push(0);
        if !verify_authenticode(&nul_path) {
            kill_process();
        }
    }

    fn install_dll_load_guard() {
        type LdrRegisterFn = unsafe extern "system" fn(
            flags: u32,
            notification_function: unsafe extern "system" fn(u32, *const c_void, *mut c_void),
            context: *mut c_void,
            cookie: *mut usize,
        ) -> NTSTATUS;

        unsafe {
            let ntdll_name: Vec<u16> = "ntdll.dll\0".encode_utf16().collect();
            let ntdll = GetModuleHandleW(ntdll_name.as_ptr());
            if ntdll.is_null() {
                return;
            }
            let proc = GetProcAddress(ntdll, b"LdrRegisterDllNotification\0".as_ptr());
            if proc.is_null() {
                return;
            }
            let register: LdrRegisterFn = std::mem::transmute(proc);
            let mut cookie: usize = 0;
            let status = register(0, on_dll_notification, null_mut(), &mut cookie);
            if status == 0 {
                let _ = DLL_NOTIFY_COOKIE.set(cookie);
            }
        }
    }

    fn check_debugger() {
        unsafe {
            if IsDebuggerPresent() != 0 {
                kill_process();
            }
            let mut remote_dbg: BOOL = 0;
            if CheckRemoteDebuggerPresent(GetCurrentProcess(), &mut remote_dbg) != 0
                && remote_dbg != 0
            {
                kill_process();
            }

            // NtQueryInformationProcess for ProcessDebugPort (7) and ProcessDebugFlags (31)
            type NtQueryInfoFn = unsafe extern "system" fn(
                HANDLE,
                u32,
                *mut c_void,
                u32,
                *mut u32,
            ) -> NTSTATUS;
            let ntdll_name: Vec<u16> = "ntdll.dll\0".encode_utf16().collect();
            let ntdll = GetModuleHandleW(ntdll_name.as_ptr());
            if !ntdll.is_null() {
                let proc = GetProcAddress(ntdll, b"NtQueryInformationProcess\0".as_ptr());
                if !proc.is_null() {
                    let nt_query: NtQueryInfoFn = std::mem::transmute(proc);
                    let mut dbg_port: usize = 0;
                    if nt_query(
                        GetCurrentProcess(),
                        7,
                        &mut dbg_port as *mut usize as *mut c_void,
                        size_of::<usize>() as u32,
                        null_mut(),
                    ) == 0
                        && dbg_port != 0
                    {
                        kill_process();
                    }
                    let mut dbg_flags: u32 = 1;
                    if nt_query(
                        GetCurrentProcess(),
                        31,
                        &mut dbg_flags as *mut u32 as *mut c_void,
                        size_of::<u32>() as u32,
                        null_mut(),
                    ) == 0
                        && dbg_flags == 0
                    {
                        kill_process();
                    }
                }
            }

            // Hardware breakpoint check (DR0..DR3)
            let mut ctx: Context64 = zeroed();
            ctx.context_flags = 0x0010_0010; // CONTEXT_AMD64 | CONTEXT_DEBUG_REGISTERS
            if GetThreadContext(GetCurrentThread(), &mut ctx) != 0 {
                if (ctx.dr0 | ctx.dr1 | ctx.dr2 | ctx.dr3) != 0 {
                    kill_process();
                }
            }
        }
    }

    fn locate_text_section() -> Option<(usize, usize)> {
        unsafe {
            let base = GetModuleHandleW(null()) as *const u8;
            if base.is_null() {
                return None;
            }
            let e_magic = *(base as *const u16);
            if e_magic != 0x5A4D {
                return None;
            }
            let e_lfanew = *(base.add(0x3C) as *const i32) as usize;
            let nt = base.add(e_lfanew);
            if *(nt as *const u32) != 0x0000_4550 {
                return None;
            }
            let num_sections = *(nt.add(6) as *const u16) as usize;
            let opt_hdr_size = *(nt.add(20) as *const u16) as usize;
            let first_section = nt.add(24 + opt_hdr_size);

            for i in 0..num_sections {
                let sec = first_section.add(i * 40);
                let name = std::slice::from_raw_parts(sec, 8);
                if name.starts_with(b".text") {
                    let vsize = *(sec.add(8) as *const u32) as usize;
                    let vaddr = *(sec.add(12) as *const u32) as usize;
                    if vsize > 0 {
                        return Some((base.add(vaddr) as usize, vsize));
                    }
                }
            }
            None
        }
    }

    fn hash_slice(addr: usize, len: usize) -> u64 {
        let bytes = unsafe { std::slice::from_raw_parts(addr as *const u8, len) };
        let mut h: u64 = 0xCBF2_9CE4_8422_2325;
        for &b in bytes {
            h ^= b as u64;
            h = h.wrapping_mul(0x0100_0000_01B3);
        }
        h
    }

    pub fn verify_heartbeat() {
        if !WATCHDOG_ACTIVE.load(Ordering::Acquire) {
            kill_process();
        }
        let now = unsafe { GetTickCount64() };
        let last = WATCHDOG_HEARTBEAT_MS.load(Ordering::Acquire);
        if now.saturating_sub(last) > 6000 {
            kill_process();
        }
    }

    pub fn init() {
        apply_process_mitigations();
        install_dll_load_guard();
        check_debugger();

        let now = unsafe { GetTickCount64() };
        WATCHDOG_HEARTBEAT_MS.store(now, Ordering::Release);
        WATCHDOG_ACTIVE.store(true, Ordering::Release);

        const CHUNK_SIZE: usize = 1024 * 1024;
        let chunks: Vec<(usize, usize, u64)> = match locate_text_section() {
            Some((base, total_len)) => {
                let mut out = Vec::with_capacity(total_len.div_ceil(CHUNK_SIZE));
                let mut off = 0usize;
                while off < total_len {
                    let len = (total_len - off).min(CHUNK_SIZE);
                    let addr = base + off;
                    out.push((addr, len, hash_slice(addr, len)));
                    off += len;
                }
                out
            }
            None => Vec::new(),
        };

        std::thread::spawn(move || {
            let mut freq: i64 = 1;
            let mut rot_idx: usize = 0;
            unsafe {
                QueryPerformanceFrequency(&mut freq);
            }
            loop {
                std::thread::sleep(Duration::from_millis(1500));

                let mut t0: i64 = 0;
                unsafe {
                    QueryPerformanceCounter(&mut t0);
                }

                check_debugger();
                if !chunks.is_empty() {
                    // Always verify chunk 0 (core startup/code) + 1 rotating chunk across full .text
                    let (a0, l0, h0) = chunks[0];
                    if hash_slice(a0, l0) != h0 {
                        kill_process();
                    }
                    let idx = rot_idx % chunks.len();
                    if idx != 0 {
                        let (ai, li, hi) = chunks[idx];
                        if hash_slice(ai, li) != hi {
                            kill_process();
                        }
                    }
                    rot_idx = rot_idx.wrapping_add(1);
                }

                let mut t1: i64 = 0;
                unsafe {
                    QueryPerformanceCounter(&mut t1);
                }
                if freq > 0 && ((t1 - t0) as f64 / freq as f64) > 1.5 {
                    kill_process();
                }

                let tick_now = unsafe { GetTickCount64() };
                WATCHDOG_HEARTBEAT_MS.store(tick_now, Ordering::Release);
            }
        });
    }
}

pub fn init() {
    #[cfg(all(target_os = "windows", not(debug_assertions)))]
    imp::init();
}

#[inline(always)]
pub fn verify_heartbeat() {
    #[cfg(all(target_os = "windows", not(debug_assertions)))]
    imp::verify_heartbeat();
}
