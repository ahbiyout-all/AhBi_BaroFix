/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * RAII Wrapper Utilities: AhBiRaii.h
 * 
 * Provides automated resource acquisition is initialization (RAII) wrappers
 * for Windows HANDLE, HKEY, HMODULE, and CoInitialize to guarantee zero handle leaks
 * across high-performance diagnostic and system maintenance operations.
 */

#ifndef AHBI_RAII_H
#define AHBI_RAII_H

#include <windows.h>

class SafeHandle {
private:
    HANDLE m_handle;
public:
    explicit SafeHandle(HANDLE h = INVALID_HANDLE_VALUE) : m_handle(h) {}
    ~SafeHandle() {
        if (m_handle != INVALID_HANDLE_VALUE && m_handle != NULL) {
            CloseHandle(m_handle);
        }
    }
    SafeHandle(const SafeHandle&) = delete;
    SafeHandle& operator=(const SafeHandle&) = delete;

    SafeHandle(SafeHandle&& other) noexcept : m_handle(other.m_handle) {
        other.m_handle = INVALID_HANDLE_VALUE;
    }
    SafeHandle& operator=(SafeHandle&& other) noexcept {
        if (this != &other) {
            if (m_handle != INVALID_HANDLE_VALUE && m_handle != NULL) {
                CloseHandle(m_handle);
            }
            m_handle = other.m_handle;
            other.m_handle = INVALID_HANDLE_VALUE;
        }
        return *this;
    }

    HANDLE get() const { return m_handle; }
    void reset(HANDLE h = INVALID_HANDLE_VALUE) {
        if (m_handle != INVALID_HANDLE_VALUE && m_handle != NULL) {
            CloseHandle(m_handle);
        }
        m_handle = h;
    }
    bool isValid() const { return m_handle != INVALID_HANDLE_VALUE && m_handle != NULL; }
    operator HANDLE() const { return m_handle; }
};

class SafeRegKey {
private:
    HKEY m_hKey;
public:
    explicit SafeRegKey(HKEY hKey = NULL) : m_hKey(hKey) {}
    ~SafeRegKey() {
        if (m_hKey != NULL) {
            RegCloseKey(m_hKey);
        }
    }
    SafeRegKey(const SafeRegKey&) = delete;
    SafeRegKey& operator=(const SafeRegKey&) = delete;

    SafeRegKey(SafeRegKey&& other) noexcept : m_hKey(other.m_hKey) {
        other.m_hKey = NULL;
    }
    SafeRegKey& operator=(SafeRegKey&& other) noexcept {
        if (this != &other) {
            if (m_hKey != NULL) {
                RegCloseKey(m_hKey);
            }
            m_hKey = other.m_hKey;
            other.m_hKey = NULL;
        }
        return *this;
    }

    HKEY get() const { return m_hKey; }
    void reset(HKEY hKey = NULL) {
        if (m_hKey != NULL) {
            RegCloseKey(m_hKey);
        }
        m_hKey = hKey;
    }
    bool isValid() const { return m_hKey != NULL; }
    operator HKEY() const { return m_hKey; }
};

class SafeLibrary {
private:
    HMODULE m_hModule;
public:
    explicit SafeLibrary(HMODULE hMod = NULL) : m_hModule(hMod) {}
    ~SafeLibrary() {
        if (m_hModule != NULL) {
            FreeLibrary(m_hModule);
        }
    }
    SafeLibrary(const SafeLibrary&) = delete;
    SafeLibrary& operator=(const SafeLibrary&) = delete;

    SafeLibrary(SafeLibrary&& other) noexcept : m_hModule(other.m_hModule) {
        other.m_hModule = NULL;
    }
    SafeLibrary& operator=(SafeLibrary&& other) noexcept {
        if (this != &other) {
            if (m_hModule != NULL) {
                FreeLibrary(m_hModule);
            }
            m_hModule = other.m_hModule;
            other.m_hModule = NULL;
        }
        return *this;
    }

    HMODULE get() const { return m_hModule; }
    void reset(HMODULE hMod = NULL) {
        if (m_hModule != NULL) {
            FreeLibrary(m_hModule);
        }
        m_hModule = hMod;
    }
    bool isValid() const { return m_hModule != NULL; }
    operator HMODULE() const { return m_hModule; }
};

class SafeComInitialize {
private:
    bool m_initialized;
public:
    explicit SafeComInitialize(DWORD dwCoInit = COINIT_APARTMENTTHREADED) {
        HRESULT hr = CoInitializeEx(NULL, dwCoInit);
        m_initialized = SUCCEEDED(hr) || hr == RPC_E_CHANGED_MODE;
    }
    ~SafeComInitialize() {
        if (m_initialized) {
            CoUninitialize();
        }
    }
    SafeComInitialize(const SafeComInitialize&) = delete;
    SafeComInitialize& operator=(const SafeComInitialize&) = delete;
};

#endif // AHBI_RAII_H
