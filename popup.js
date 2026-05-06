document.addEventListener('DOMContentLoaded', () => {
  const toggleCheckbox = document.getElementById('toggle-pet');

  // 初始化状态
  chrome.storage.local.get(['petVisible'], (result) => {
    // 默认为 true
    toggleCheckbox.checked = result.petVisible !== false;
  });

  // 监听切换
  toggleCheckbox.addEventListener('change', (e) => {
    const isVisible = e.target.checked;
    
    // 保存状态
    chrome.storage.local.set({ petVisible: isVisible });

    // 通知当前活跃标签页更新显示状态
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs.length > 0) {
        chrome.tabs.sendMessage(tabs[0].id, {
          action: 'toggleVisibility',
          visible: isVisible
        }).catch(() => {
          // 忽略在无法注入 content script 的页面（如 chrome://）上发送消息导致的报错
        });
      }
    });
  });
});
