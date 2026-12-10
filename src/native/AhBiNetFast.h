/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 6: AhBiNetFast.h (Ultra-Fast Adapter Telemetry, WOL Magic Packet & Port Hardening)
 * 
 * Bypasses WMI and PowerShell completely:
 * - Queries all network adapters, IPv4, IPv6, MAC, Gateway, and Subnet in <5ms via IPHLPAPI.
 * - Broadcasts 102-byte Wake-On-LAN (WOL) Magic Packets directly via Win32 UDP sockets.
 * - Performs ultra-fast TCP port connectivity checks without spawning child processes.
 */

#ifndef AHBI_NET_FAST_H
#define AHBI_NET_FAST_H

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif

#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>

#ifdef AHBI_EXPORTS
#define AHBI_API extern "C" __declspec(dllexport)
#else
#define AHBI_API extern "C"
#endif

struct AhBiAdapterInfo {
    char name[128];
    char description[256];
    char macAddress[32];
    char ipv4[64];
    char ipv6[128];
    char gateway[64];
    bool isOperational;
    bool isDhcpEnabled;
    unsigned __int64 speedBps;
};

AHBI_API bool AhBiNet_SendWolMagicPacket(const char* macAddressHex, const char* broadcastIp, unsigned short port);
AHBI_API bool AhBiNet_TestPort(const char* host, unsigned short port, unsigned int timeoutMs);
AHBI_API const char* AhBiNet_GetNetworkTelemetryJson();

#endif // AHBI_NET_FAST_H
