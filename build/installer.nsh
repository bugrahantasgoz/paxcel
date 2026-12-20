; Paxcel kurulum eklentisi
; .paxcel dosyalari dogrudan Paxcel ile acilir (package.json -> fileAssociations).
; Excel/ODS/CSV dosyalarinda varsayilan program degistirilmez; Paxcel yalnizca
; sag tik > "Birlikte ac" listesine eklenir.

!macro paxOpenWith EXT
  WriteRegStr SHCTX "Software\Classes\${EXT}\OpenWithProgids" "Paxcel.Spreadsheet" ""
  WriteRegStr SHCTX "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\SupportedTypes" "${EXT}" ""
!macroend

!macro paxOpenWithRemove EXT
  DeleteRegValue SHCTX "Software\Classes\${EXT}\OpenWithProgids" "Paxcel.Spreadsheet"
!macroend

!macro customInstall
  WriteRegStr SHCTX "Software\Classes\Paxcel.Spreadsheet" "" "Hesap tablosu (Paxcel)"
  WriteRegStr SHCTX "Software\Classes\Paxcel.Spreadsheet\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Classes\Paxcel.Spreadsheet\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr SHCTX "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}" "FriendlyAppName" "Paxcel"
  WriteRegStr SHCTX "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  !insertmacro paxOpenWith ".xlsx"
  !insertmacro paxOpenWith ".xlsm"
  !insertmacro paxOpenWith ".xls"
  !insertmacro paxOpenWith ".ods"
  !insertmacro paxOpenWith ".csv"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend

!macro customUnInstall
  !insertmacro paxOpenWithRemove ".xlsx"
  !insertmacro paxOpenWithRemove ".xlsm"
  !insertmacro paxOpenWithRemove ".xls"
  !insertmacro paxOpenWithRemove ".ods"
  !insertmacro paxOpenWithRemove ".csv"
  DeleteRegKey SHCTX "Software\Classes\Paxcel.Spreadsheet"
  DeleteRegKey SHCTX "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend
