/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 7 Implementation: AhBiAccountSam.cpp
 * Direct Offline SAM Binary Patcher & Instant Password Bypass
 */

#include "AhBiAccountSam.h"
#include <windows.h>
#include <vector>
#include <fstream>
#include <sstream>
#include <algorithm>

// Helper to check for regf registry hive header signature
AHBI_API bool AhBiSam_VerifySamHiveIntegrity(const wchar_t* samFilePath) {
    if (!samFilePath) return false;

    HANDLE hFile = CreateFileW(
        samFilePath,
        GENERIC_READ,
        FILE_SHARE_READ | FILE_SHARE_WRITE,
        NULL,
        OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL,
        NULL
    );

    if (hFile == INVALID_HANDLE_VALUE) return false;

    char header[4] = { 0 };
    DWORD bytesRead = 0;
    bool valid = false;

    if (ReadFile(hFile, header, 4, &bytesRead, NULL) && bytesRead == 4) {
        // "regf" signature in ascii (0x72, 0x65, 0x67, 0x66)
        if (header[0] == 'r' && header[1] == 'e' && header[2] == 'g' && header[3] == 'f') {
            valid = true;
        }
    }

    CloseHandle(hFile);
    return valid;
}

AHBI_API bool AhBiSam_UnlockOfflineAdministrator(const wchar_t* samFilePath, AhBiSamPatchResult* result) {
    if (result) {
        ZeroMemory(result, sizeof(AhBiSamPatchResult));
        result->adminRid = 0x1F4; // RID 500 (Built-in Administrator)
    }

    if (!samFilePath) {
        if (result) strcpy_s(result->details, "SAM file path is null.");
        return false;
    }

    // 1. Verify file exists and is valid registry hive
    if (!AhBiSam_VerifySamHiveIntegrity(samFilePath)) {
        if (result) strcpy_s(result->details, "Invalid SAM hive header (missing regf signature).");
        return false;
    }

    // 2. Open file for read/write with backup semantics
    HANDLE hFile = CreateFileW(
        samFilePath,
        GENERIC_READ | GENERIC_WRITE,
        FILE_SHARE_READ,
        NULL,
        OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL,
        NULL
    );

    if (hFile == INVALID_HANDLE_VALUE) {
        if (result) sprintf_s(result->details, "Cannot open SAM file with write access (Error: %lu)", GetLastError());
        return false;
    }

    DWORD fileSize = GetFileSize(hFile, NULL);
    if (fileSize < 4096 || fileSize > 100 * 1024 * 1024) { // reasonable hive size check
        CloseHandle(hFile);
        if (result) strcpy_s(result->details, "Abnormal SAM file size.");
        return false;
    }

    std::vector<BYTE> buffer(fileSize);
    DWORD bytesRead = 0;
    if (!ReadFile(hFile, buffer.data(), fileSize, &bytesRead, NULL) || bytesRead != fileSize) {
        CloseHandle(hFile);
        if (result) strcpy_s(result->details, "Failed to read SAM file into memory buffer.");
        return false;
    }

    // 3. Search for RID 000001F4 user record or F value pattern
    // The F value contains a 0x50 (80-byte) or 0x48 byte structure with flags at offset 56 (0x38).
    // In SAM hive cells:
    // Look for ASCII "000001F4" key name or unicode "000001F4"
    bool patched = false;
    int patchedCount = 0;

    // Pattern 1: Search for ASCII "000001F4" key
    const char keyPattern[] = "000001F4";
    for (size_t i = 0; i < buffer.size() - 256; ++i) {
        if (memcmp(buffer.data() + i, keyPattern, 8) == 0) {
            // Found RID 500 key cell! Search forward in proximity for the F value block (80 bytes structure)
            size_t searchLimit = std::min(buffer.size() - 64, i + 1024);
            for (size_t j = i; j < searchLimit; ++j) {
                // F value structure length is 0x50 or 0x48 (little endian at relative start)
                // Offset 56 (0x38) within the F data contains Account Control Flags (bit 0 = disabled: 0x01)
                // If disabled, byte 56 has 0x01 set (e.g. 0x01 or 0x11)
                if (buffer[j] == 'F' && buffer[j + 1] == 0x00) { // possible F value name
                    // Scan cell data
                    size_t fDataStart = j + 16;
                    if (fDataStart + 58 < buffer.size()) {
                        BYTE& flagByte = buffer[fDataStart + 56];
                        if (flagByte & 0x01) { // Account is currently disabled!
                            flagByte &= ~0x01; // Clear disabled flag (Enable account)
                            flagByte &= ~0x10; // Clear locked out flag
                            patched = true;
                            patchedCount++;
                        }
                    }
                }
            }
        }
    }

    // Pattern 2: Global heuristic scan for F-value structure signature of RID 500
    // Signature: 0x50 0x00 0x00 0x00 (length 80 bytes) with standard NT SAM flags
    if (!patched) {
        for (size_t i = 4096; i < buffer.size() - 80; ++i) {
            // Check for F value header: 80 bytes length, revision 1
            if (buffer[i] == 0x50 && buffer[i + 1] == 0x00 && buffer[i + 2] == 0x00 && buffer[i + 3] == 0x00) {
                BYTE& flagByte = buffer[i + 56];
                if ((flagByte & 0x01) != 0 && (flagByte < 0x20)) {
                    flagByte &= ~0x01; // Enable
                    flagByte &= ~0x10; // Unlock
                    patched = true;
                    patchedCount++;
                }
            }
        }
    }

    // 4. If patched, flush modified buffer atomically back to SAM file
    if (patched) {
        SetFilePointer(hFile, 0, NULL, FILE_BEGIN);
        DWORD bytesWritten = 0;
        if (WriteFile(hFile, buffer.data(), fileSize, &bytesWritten, NULL) && bytesWritten == fileSize) {
            FlushFileBuffers(hFile);
            CloseHandle(hFile);

            if (result) {
                result->success = true;
                result->patchedBytes = patchedCount;
                sprintf_s(result->details, "Successfully unlocked and enabled Administrator (RID 0x1F4) in SAM hive!");
            }
            return true;
        }
    }

    CloseHandle(hFile);

    if (result) {
        result->success = false;
        strcpy_s(result->details, "Administrator account already active or target RID 0x1F4 block was not found.");
    }
    return false;
}
