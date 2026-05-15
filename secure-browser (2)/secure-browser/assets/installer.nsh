; NSIS custom installer script for ProctorAI Secure Browser
; Adds registry entries to prevent multiple instances at login

!macro customInstall
  ; Register app in Windows registry
  WriteRegStr HKLM "Software\ProctorAI\SecureBrowser" "InstallPath" "$INSTDIR"
  WriteRegStr HKLM "Software\ProctorAI\SecureBrowser" "Version" "1.0.0"
!macroend

!macro customUnInstall
  DeleteRegKey HKLM "Software\ProctorAI\SecureBrowser"
!macroend
