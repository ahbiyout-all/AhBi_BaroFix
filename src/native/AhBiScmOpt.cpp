/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 12 Implementation: AhBiScmOpt.cpp
 * Direct Win32 Service Control Manager & Driver Engine
 */

#include "AhBiScmOpt.h"
#include <windows.h>
#include <sstream>
#include <string>
#include <vector>
#include <mutex>

#pragma comment(lib, "advapi32.lib")

static std::mutex g_scmMutex;
static std::string g_scmJsonCache = "[]";

// Key telemetry and bloatware services to safely optimize
static const wchar_t* TELEMETRY_SERVICES[] = {
    L"DiagTrack",              // Connected User Experiences and Telemetry
    L"dmwappushservice",       // Device Management Wireless Application Protocol
    L"diagnosticshub.standardcollector.service", // Diagnostics Hub Standard Collector
    L"SysMain",                // Superfetch (heavy SSD wear/stutter)
    L"WSearch",                // Windows Search Indexer (resource hog on gaming/low-end)
    L"MapsBroker",             // Downloaded Maps Manager
    L"RetailDemo",             // Retail Demo Service
    L"lfsvc",                  // Geolocation Service
    L"SensorService",          // Sensor Service
    L"SensrSvc",               // Sensor Monitoring Service
    L"TroubleshootingSvc",     // Recommended Troubleshooting
    L"WalletService",          // Wallet Service
    L"SharedAccess",           // Internet Connection Sharing
    L"XblAuthManager",         // Xbox Live Auth (optional toggle)
    L"XblGameSave",            // Xbox Live Game Save
    L"XboxNetApiSvc"           // Xbox Live Networking Service
};

AHBI_API bool AhBiScm_SetServiceStartup(const wchar_t* serviceName, DWORD startType) {
    if (!serviceName) return false;

    SC_HANDLE hSCM = OpenSCManagerW(NULL, NULL, SC_MANAGER_ALL_ACCESS);
    if (!hSCM) return false;

    SC_HANDLE hService = OpenServiceW(hSCM, serviceName, SERVICE_CHANGE_CONFIG | SERVICE_QUERY_STATUS);
    if (!hService) {
        CloseServiceHandle(hSCM);
        return false;
    }

    BOOL ok = ChangeServiceConfigW(
        hService,
        SERVICE_NO_CHANGE,
        startType,
        SERVICE_NO_CHANGE,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL
    );

    CloseServiceHandle(hService);
    CloseServiceHandle(hSCM);
    return ok != FALSE;
}

AHBI_API bool AhBiScm_StopService(const wchar_t* serviceName) {
    if (!serviceName) return false;

    SC_HANDLE hSCM = OpenSCManagerW(NULL, NULL, SC_MANAGER_ALL_ACCESS);
    if (!hSCM) return false;

    SC_HANDLE hService = OpenServiceW(hSCM, serviceName, SERVICE_STOP | SERVICE_QUERY_STATUS);
    if (!hService) {
        CloseServiceHandle(hSCM);
        return false;
    }

    SERVICE_STATUS status;
    BOOL ok = ControlService(hService, SERVICE_CONTROL_STOP, &status);

    CloseServiceHandle(hService);
    CloseServiceHandle(hSCM);
    return ok != FALSE;
}

AHBI_API bool AhBiScm_StartService(const wchar_t* serviceName) {
    if (!serviceName) return false;

    SC_HANDLE hSCM = OpenSCManagerW(NULL, NULL, SC_MANAGER_ALL_ACCESS);
    if (!hSCM) return false;

    SC_HANDLE hService = OpenServiceW(hSCM, serviceName, SERVICE_START | SERVICE_QUERY_STATUS);
    if (!hService) {
        CloseServiceHandle(hSCM);
        return false;
    }

    BOOL ok = StartServiceW(hService, 0, NULL);

    CloseServiceHandle(hService);
    CloseServiceHandle(hSCM);
    return ok != FALSE;
}

AHBI_API bool AhBiScm_BatchOptimizeTelemetryServices(int* outModifiedCount) {
    int modified = 0;
    SC_HANDLE hSCM = OpenSCManagerW(NULL, NULL, SC_MANAGER_ALL_ACCESS);
    if (!hSCM) return false;

    for (const wchar_t* sName : TELEMETRY_SERVICES) {
        SC_HANDLE hService = OpenServiceW(hSCM, sName, SERVICE_CHANGE_CONFIG | SERVICE_STOP | SERVICE_QUERY_STATUS);
        if (hService) {
            // Change to Disabled
            if (ChangeServiceConfigW(hService, SERVICE_NO_CHANGE, SERVICE_DISABLED, SERVICE_NO_CHANGE, NULL, NULL, NULL, NULL, NULL, NULL, NULL)) {
                modified++;
            }
            // Stop if currently active
            SERVICE_STATUS sStatus;
            ControlService(hService, SERVICE_CONTROL_STOP, &sStatus);
            CloseServiceHandle(hService);
        }
    }

    CloseServiceHandle(hSCM);
    if (outModifiedCount) *outModifiedCount = modified;
    return modified > 0;
}

AHBI_API bool AhBiScm_BatchRestoreDefaultServices(int* outModifiedCount) {
    int modified = 0;
    SC_HANDLE hSCM = OpenSCManagerW(NULL, NULL, SC_MANAGER_ALL_ACCESS);
    if (!hSCM) return false;

    for (const wchar_t* sName : TELEMETRY_SERVICES) {
        SC_HANDLE hService = OpenServiceW(hSCM, sName, SERVICE_CHANGE_CONFIG | SERVICE_QUERY_STATUS);
        if (hService) {
            // Restore to Demand Start (Manual)
            if (ChangeServiceConfigW(hService, SERVICE_NO_CHANGE, SERVICE_DEMAND_START, SERVICE_NO_CHANGE, NULL, NULL, NULL, NULL, NULL, NULL, NULL)) {
                modified++;
            }
            CloseServiceHandle(hService);
        }
    }

    CloseServiceHandle(hSCM);
    if (outModifiedCount) *outModifiedCount = modified;
    return modified > 0;
}

AHBI_API const char* AhBiScm_QueryServicesJson() {
    std::lock_guard<std::mutex> lock(g_scmMutex);
    SC_HANDLE hSCM = OpenSCManagerW(NULL, NULL, SC_MANAGER_ENUMERATE_SERVICE | SC_MANAGER_CONNECT);
    if (!hSCM) {
        g_scmJsonCache = "[]";
        return g_scmJsonCache.c_str();
    }

    std::ostringstream ss;
    ss << "[";
    bool first = true;

    for (const wchar_t* sName : TELEMETRY_SERVICES) {
        SC_HANDLE hService = OpenServiceW(hSCM, sName, SERVICE_QUERY_STATUS | SERVICE_QUERY_CONFIG);
        if (hService) {
            SERVICE_STATUS_PROCESS ssp;
            DWORD bytesNeeded = 0;
            DWORD state = 0;
            if (QueryServiceStatusEx(hService, SC_STATUS_PROCESS_INFO, (LPBYTE)&ssp, sizeof(ssp), &bytesNeeded)) {
                state = ssp.dwCurrentState;
            }

            DWORD startType = 0;
            DWORD qcbSize = 0;
            QueryServiceConfigW(hService, NULL, 0, &qcbSize);
            if (qcbSize > 0) {
                std::vector<BYTE> qcb(qcbSize);
                if (QueryServiceConfigW(hService, (LPQUERY_SERVICE_CONFIGW)qcb.data(), qcbSize, &bytesNeeded)) {
                    startType = ((LPQUERY_SERVICE_CONFIGW)qcb.data())->dwStartType;
                }
            }

            char u8Name[128] = { 0 };
            WideCharToMultiByte(CP_UTF8, 0, sName, -1, u8Name, sizeof(u8Name), NULL, NULL);

            if (!first) ss << ",";
            first = false;

            ss << "{"
               << "\"name\":\"" << u8Name << "\","
               << "\"state\":" << state << ","
               << "\"isRunning\":" << (state == SERVICE_RUNNING ? "true" : "false") << ","
               << "\"startType\":" << startType << ","
               << "\"isDisabled\":" << (startType == SERVICE_DISABLED ? "true" : "false")
               << "}";

            CloseServiceHandle(hService);
        }
    }

    ss << "]";
    CloseServiceHandle(hSCM);
    g_scmJsonCache = ss.str();
    return g_scmJsonCache.c_str();
}
