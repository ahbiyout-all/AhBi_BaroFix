/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 6 Implementation: AhBiNetFast.cpp
 * Ultra-Fast Adapter Telemetry, WOL Magic Packet & Port Hardening
 */

#include "AhBiNetFast.h"
#include <winsock2.h>
#include <ws2tcpip.h>
#include <iphlpapi.h>
#include <sstream>
#include <vector>
#include <iomanip>
#include <mutex>

#pragma comment(lib, "ws2_32.lib")
#pragma comment(lib, "iphlpapi.lib")

static std::mutex g_netMutex;
static std::string g_netTelemetryCache = "{}";

// Helper to parse MAC address string "AA:BB:CC:DD:EE:FF" or "AA-BB-CC-DD-EE-FF" to 6 bytes
static bool ParseMacAddress(const char* macStr, BYTE macBytes[6]) {
    if (!macStr) return false;
    unsigned int bytes[6];
    char sep;
    if (sscanf_s(macStr, "%02x%c%02x%c%02x%c%02x%c%02x%c%02x",
        &bytes[0], &sep, 1,
        &bytes[1], &sep, 1,
        &bytes[2], &sep, 1,
        &bytes[3], &sep, 1,
        &bytes[4], &sep, 1,
        &bytes[5]) == 11) {
        for (int i = 0; i < 6; ++i) macBytes[i] = (BYTE)bytes[i];
        return true;
    }
    // Also try continuous hex "AABBCCDDEEFF"
    if (sscanf_s(macStr, "%02x%02x%02x%02x%02x%02x",
        &bytes[0], &bytes[1], &bytes[2], &bytes[3], &bytes[4], &bytes[5]) == 6) {
        for (int i = 0; i < 6; ++i) macBytes[i] = (BYTE)bytes[i];
        return true;
    }
    return false;
}

AHBI_API bool AhBiNet_SendWolMagicPacket(const char* macAddressHex, const char* broadcastIp, unsigned short port) {
    if (!macAddressHex) return false;

    BYTE targetMac[6];
    if (!ParseMacAddress(macAddressHex, targetMac)) return false;

    // 102-byte Magic Packet: 6 bytes of 0xFF followed by 16 repetitions of target MAC
    BYTE packet[102];
    memset(packet, 0xFF, 6);
    for (int i = 0; i < 16; ++i) {
        memcpy(packet + 6 + (i * 6), targetMac, 6);
    }

    WSADATA wsaData;
    if (WSAStartup(MAKEWORD(2, 2), &wsaData) != 0) return false;

    SOCKET sock = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
    if (sock == INVALID_SOCKET) {
        WSACleanup();
        return false;
    }

    // Enable Broadcast option
    BOOL bBroadcast = TRUE;
    if (setsockopt(sock, SOL_SOCKET, SO_BROADCAST, (const char*)&bBroadcast, sizeof(bBroadcast)) < 0) {
        closesocket(sock);
        WSACleanup();
        return false;
    }

    sockaddr_in targetAddr;
    ZeroMemory(&targetAddr, sizeof(targetAddr));
    targetAddr.sin_family = AF_INET;
    targetAddr.sin_port = htons(port ? port : 9); // default WOL port 9 (or 7)
    
    const char* bcastStr = (broadcastIp && strlen(broadcastIp) > 0) ? broadcastIp : "255.255.255.255";
    inet_pton(AF_INET, bcastStr, &targetAddr.sin_addr);

    int sent = sendto(sock, (const char*)packet, sizeof(packet), 0, (sockaddr*)&targetAddr, sizeof(targetAddr));
    closesocket(sock);
    WSACleanup();

    return (sent == sizeof(packet));
}

AHBI_API bool AhBiNet_TestPort(const char* host, unsigned short port, unsigned int timeoutMs) {
    if (!host || port == 0) return false;

    WSADATA wsaData;
    if (WSAStartup(MAKEWORD(2, 2), &wsaData) != 0) return false;

    SOCKET sock = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (sock == INVALID_SOCKET) {
        WSACleanup();
        return false;
    }

    // Set non-blocking mode to implement timeout
    u_long mode = 1;
    ioctlsocket(sock, FIONBIO, &mode);

    sockaddr_in addr;
    ZeroMemory(&addr, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons(port);
    inet_pton(AF_INET, host, &addr.sin_addr);

    connect(sock, (sockaddr*)&addr, sizeof(addr));

    fd_set writeSet;
    FD_ZERO(&writeSet);
    FD_SET(sock, &writeSet);

    timeval tv;
    tv.tv_sec = timeoutMs / 1000;
    tv.tv_usec = (timeoutMs % 1000) * 1000;

    int res = select(0, NULL, &writeSet, NULL, &tv);
    bool isConnected = false;

    if (res > 0) {
        int so_error = 0;
        int len = sizeof(so_error);
        getsockopt(sock, SOL_SOCKET, SO_ERROR, (char*)&so_error, &len);
        if (so_error == 0) isConnected = true;
    }

    closesocket(sock);
    WSACleanup();
    return isConnected;
}

AHBI_API const char* AhBiNet_GetNetworkTelemetryJson() {
    std::lock_guard<std::mutex> lock(g_netMutex);
    std::ostringstream ss;
    ss << "{\"adapters\":[";

    ULONG flags = GAA_FLAG_INCLUDE_GATEWAYS | GAA_FLAG_INCLUDE_PREFIX;
    ULONG bufferSize = 15000;
    std::vector<BYTE> buffer(bufferSize);
    PIP_ADAPTER_ADDRESSES pAddresses = (PIP_ADAPTER_ADDRESSES)buffer.data();

    DWORD status = GetAdaptersAddresses(AF_UNSPEC, flags, NULL, pAddresses, &bufferSize);
    if (status == ERROR_BUFFER_OVERFLOW) {
        buffer.resize(bufferSize);
        pAddresses = (PIP_ADAPTER_ADDRESSES)buffer.data();
        status = GetAdaptersAddresses(AF_UNSPEC, flags, NULL, pAddresses, &bufferSize);
    }

    int count = 0;
    if (status == NO_ERROR && pAddresses) {
        for (PIP_ADAPTER_ADDRESSES pCurr = pAddresses; pCurr != NULL; pCurr = pCurr->Next) {
            // Ignore loopback adapters
            if (pCurr->IfType == IF_TYPE_SOFTWARE_LOOPBACK) continue;

            if (count > 0) ss << ",";

            // Format MAC address
            char macStr[32] = { 0 };
            if (pCurr->PhysicalAddressLength == 6) {
                sprintf_s(macStr, sizeof(macStr), "%02X:%02X:%02X:%02X:%02X:%02X",
                    pCurr->PhysicalAddress[0], pCurr->PhysicalAddress[1],
                    pCurr->PhysicalAddress[2], pCurr->PhysicalAddress[3],
                    pCurr->PhysicalAddress[4], pCurr->PhysicalAddress[5]);
            }

            // Extract Friendly Name (wide to u8)
            char friendlyName[128] = { 0 };
            WideCharToMultiByte(CP_UTF8, 0, pCurr->FriendlyName, -1, friendlyName, sizeof(friendlyName), NULL, NULL);

            // Extract Description (wide to u8)
            char desc[256] = { 0 };
            WideCharToMultiByte(CP_UTF8, 0, pCurr->Description, -1, desc, sizeof(desc), NULL, NULL);

            // Extract IPv4 & IPv6
            std::string ipv4 = "";
            std::string ipv6 = "";
            for (PIP_ADAPTER_UNICAST_ADDRESS pUni = pCurr->FirstUnicastAddress; pUni != NULL; pUni = pUni->Next) {
                char ipBuffer[128] = { 0 };
                sockaddr* sa = pUni->Address.lpSockaddr;
                if (sa->sa_family == AF_INET) {
                    sockaddr_in* sin = (sockaddr_in*)sa;
                    inet_ntop(AF_INET, &sin->sin_addr, ipBuffer, sizeof(ipBuffer));
                    if (ipv4.empty()) ipv4 = ipBuffer;
                } else if (sa->sa_family == AF_INET6) {
                    sockaddr_in6* sin6 = (sockaddr_in6*)sa;
                    inet_ntop(AF_INET6, &sin6->sin6_addr, ipBuffer, sizeof(ipBuffer));
                    if (ipv6.empty()) ipv6 = ipBuffer;
                }
            }

            // Extract Gateway
            std::string gateway = "";
            if (pCurr->FirstGatewayAddress) {
                char gwBuffer[128] = { 0 };
                sockaddr* sa = pCurr->FirstGatewayAddress->Address.lpSockaddr;
                if (sa->sa_family == AF_INET) {
                    sockaddr_in* sin = (sockaddr_in*)sa;
                    inet_ntop(AF_INET, &sin->sin_addr, gwBuffer, sizeof(gwBuffer));
                    gateway = gwBuffer;
                }
            }

            unsigned __int64 speedMbps = 0;
            if (pCurr->OperStatus == IfOperStatusUp && pCurr->TransmitLinkSpeed > 0 && pCurr->TransmitLinkSpeed != (unsigned __int64)-1) {
                speedMbps = pCurr->TransmitLinkSpeed / 1000000;
            }

            ss << "{"
               << "\"name\":\"" << friendlyName << "\","
               << "\"description\":\"" << desc << "\","
               << "\"mac\":\"" << macStr << "\","
               << "\"ipv4\":\"" << ipv4 << "\","
               << "\"ipv6\":\"" << ipv6 << "\","
               << "\"gateway\":\"" << gateway << "\","
               << "\"isOperational\":" << (pCurr->OperStatus == IfOperStatusUp ? "true" : "false") << ","
               << "\"dhcpEnabled\":" << (pCurr->Dhcpv4Enabled ? "true" : "false") << ","
               << "\"speedMbps\":" << speedMbps
               << "}";
            count++;
        }
    }

    ss << "],\"totalCount\":" << count << "}";
    g_netTelemetryCache = ss.str();
    return g_netTelemetryCache.c_str();
}
