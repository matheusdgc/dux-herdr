# herdr-notify: Windows toast for the Herdr agent team (Windows PowerShell 5.1: WinRT toasts).
# Usage: powershell.exe -NoProfile -ExecutionPolicy Bypass -File herdr-notify.ps1 "<title>" "<body>"
param([string]$Title = 'Herdr', [string]$Body = '')
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
$text = $xml.GetElementsByTagName('text')
$text.Item(0).AppendChild($xml.CreateTextNode($Title)) > $null
$text.Item(1).AppendChild($xml.CreateTextNode($Body)) > $null
$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($xml))
