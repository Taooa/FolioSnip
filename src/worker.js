function clearLegacyData() {
  indexedDB.deleteDatabase('webpage-saver');
  void chrome.action.setBadgeText({text: ''});
}
chrome.runtime.onInstalled.addListener(clearLegacyData);
chrome.runtime.onStartup.addListener(clearLegacyData);
