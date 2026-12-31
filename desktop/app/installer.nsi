; Per-user installer: no administrator rights, nothing outside the game folder.
Unicode true
ManifestDPIAware true
RequestExecutionLevel user
; LZMA saves 60 MB of download, but installing takes twice as long.
SetCompressor zlib
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define PROGRAM "My Heroes.exe"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\MyHeroes"
!define LINK_KEY "Software\Classes\myheroes"
!define DATA "$LOCALAPPDATA\My Heroes\donnees"

!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "FileFunc.nsh"

Name "My Heroes"
OutFile "${SETUP}"
InstallDir "$LOCALAPPDATA\Programs\My Heroes"
InstallDirRegKey HKCU "${UNINSTALL_KEY}" "InstallLocation"
BrandingText "My Heroes ${VERSION}"
VIProductVersion "${NUMBERS}.0"
VIAddVersionKey "ProductName" "My Heroes"
VIAddVersionKey "CompanyName" "NTH Studio"
VIAddVersionKey "FileDescription" "My Heroes"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Copyright (c) 2026 Nicolas Thiennet"

!define MUI_FINISHPAGE_RUN "$INSTDIR\${PROGRAM}"
!define MUI_FINISHPAGE_SHOWREADME
!define MUI_FINISHPAGE_SHOWREADME_TEXT "$(DESKTOP_SHORTCUT)"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION CreateDesktopShortcut
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"
!insertmacro MUI_LANGUAGE "English"

LangString DESKTOP_SHORTCUT ${LANG_FRENCH} "Créer un raccourci sur le Bureau"
LangString DESKTOP_SHORTCUT ${LANG_ENGLISH} "Create a desktop shortcut"
LangString NEEDS_WINDOWS ${LANG_FRENCH} "My Heroes demande Windows 10 ou 11, en 64 bits."
LangString NEEDS_WINDOWS ${LANG_ENGLISH} "My Heroes needs 64-bit Windows 10 or 11."
LangString STILL_RUNNING ${LANG_FRENCH} "My Heroes est ouvert. Fermez le jeu, puis cliquez sur Réessayer."
LangString STILL_RUNNING ${LANG_ENGLISH} "My Heroes is open. Close the game, then click Retry."
LangString UPDATE_FAILED ${LANG_FRENCH} "L'ancienne version n'a pas pu être retirée. Redémarrez le PC, puis relancez l'installation. Vos parties sont intactes."
LangString UPDATE_FAILED ${LANG_ENGLISH} "The previous version could not be removed. Restart the PC, then run this setup again. Your games are untouched."
LangString GAMES_KEPT ${LANG_FRENCH} "My Heroes est désinstallé. Vos parties sont conservées dans :$\r$\n$LOCALAPPDATA\My Heroes"
LangString GAMES_KEPT ${LANG_ENGLISH} "My Heroes is uninstalled. Your games are kept in:$\r$\n$LOCALAPPDATA\My Heroes"

; A running program cannot be opened for writing. A game killed earlier may also
; have left its database running from the folder being replaced.
!macro CLOSE_GAME
  StrCpy $1 0
  ${Do}
    ${IfNot} ${FileExists} "$INSTDIR\${PROGRAM}"
      ${ExitDo}
    ${EndIf}
    ClearErrors
    FileOpen $0 "$INSTDIR\${PROGRAM}" a
    ${IfNot} ${Errors}
      FileClose $0
      ${ExitDo}
    ${EndIf}
    ; The game needs a few seconds to close its database after its window.
    ${If} $1 < 20
      IntOp $1 $1 + 1
      Sleep 500
    ${Else}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(STILL_RUNNING)" /SD IDCANCEL IDRETRY +3
        SetErrorLevel 2
        Quit
      StrCpy $1 0
    ${EndIf}
  ${Loop}
  ${If} ${FileExists} "${DATA}\database\postmaster.pid"
  ${AndIf} ${FileExists} "$INSTDIR\resources\runtime\pgsql\bin\pg_ctl.exe"
    nsExec::Exec '"$INSTDIR\resources\runtime\pgsql\bin\pg_ctl.exe" stop -D "${DATA}\database" -m fast -w'
    Pop $0
  ${EndIf}
!macroend

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "$(NEEDS_WINDOWS)" /SD IDOK
    SetErrorLevel 1
    Quit
  ${EndIf}
FunctionEnd

Function CreateDesktopShortcut
  SetOutPath "$INSTDIR"
  CreateShortcut "$DESKTOP\My Heroes.lnk" "$INSTDIR\${PROGRAM}"
FunctionEnd

Section
  !insertmacro CLOSE_GAME
  ${If} ${FileExists} "$INSTDIR\Uninstall.exe"
    ; The previous version removes its own files, so none is left behind.
    ExecWait '"$INSTDIR\Uninstall.exe" /S /UPDATE _?=$INSTDIR' $0
    ${If} $0 <> 0
    ${OrIf} ${FileExists} "$INSTDIR\${PROGRAM}"
      MessageBox MB_ICONSTOP "$(UPDATE_FAILED)" /SD IDOK
      SetErrorLevel 3
      Quit
    ${EndIf}
  ${EndIf}
  SetOutPath "$INSTDIR"
  File /r "${SOURCE}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\My Heroes.lnk" "$INSTDIR\${PROGRAM}"
  ; Invitations open the game. After "--", nothing in a link can be taken for an option.
  WriteRegStr HKCU "${LINK_KEY}" "" "URL:My Heroes"
  WriteRegStr HKCU "${LINK_KEY}" "URL Protocol" ""
  WriteRegStr HKCU "${LINK_KEY}\DefaultIcon" "" '"$INSTDIR\${PROGRAM}",0'
  WriteRegStr HKCU "${LINK_KEY}\shell\open\command" "" '"$INSTDIR\${PROGRAM}" -- "%1"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "My Heroes"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "NTH Studio"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\${PROGRAM}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "EstimatedSize" ${SIZE}
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  !insertmacro CLOSE_GAME
  SetOutPath "$TEMP"
  ; Written by the game server while it runs.
  RMDir /r "$INSTDIR\resources\game\.next\cache"
  !include "${REMOVE}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  ${GetParameters} $1
  ClearErrors
  ${GetOptions} $1 "/UPDATE" $2
  ${If} ${Errors}
    Delete "$SMPROGRAMS\My Heroes.lnk"
    Delete "$DESKTOP\My Heroes.lnk"
    DeleteRegKey HKCU "${LINK_KEY}"
    DeleteRegKey HKCU "${UNINSTALL_KEY}"
    MessageBox MB_ICONINFORMATION "$(GAMES_KEPT)" /SD IDOK
  ${EndIf}
SectionEnd
