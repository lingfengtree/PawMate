(function() {
  const PET_ID = 'pawmate-container';
  let petContainer = document.getElementById(PET_ID);
  let isDragging = false;
  let patrolTimeout = null;
  let walkTimeout = null;
  let patrolEndTime = 0;
  const PATROL_DURATION = 5 * 60 * 1000; // 5分钟
  let initialHomeX = 0;
  let initialHomeY = 0;

  function initPet() {
    if (petContainer) return; // 已存在则不重复创建

    petContainer = document.createElement('div');
    petContainer.id = PET_ID;
    
    const petSprite = document.createElement('div');
    petSprite.className = 'pet-sprite pet-idle';
    
    // 设置素材图片路径占位符
    const imageUrl = chrome.runtime.getURL('assets/default-cat.png');
    petSprite.style.setProperty('--pet-image', `url('${imageUrl}')`);

    petContainer.appendChild(petSprite);
    document.body.appendChild(petContainer);

    // 等待 DOM 渲染后强制接管绝对物理坐标
    setTimeout(() => {
      const petWidth = petContainer.offsetWidth || 100;
      // 默认位置：中上方
      initialHomeX = (window.innerWidth - petWidth) / 2;
      initialHomeY = window.innerHeight * 0.15;

      petContainer.style.left = `${initialHomeX}px`;
      petContainer.style.top = `${initialHomeY}px`;
      
      initDrag(petContainer);
      checkVisibility();
    }, 50);
  }

  // -------------------------
  // AI 自动巡逻引擎 (State Machine)
  // -------------------------
  function resetAndStartPatrol() {
    patrolEndTime = Date.now() + PATROL_DURATION;
    startPatrol();
  }

  function startPatrol() {
    stopPatrol(); // 确保单例，防止时间线分裂
    
    if (Date.now() > patrolEndTime) {
      returnHomeAndStop(); // 超过活跃时间，回城并待机
      return;
    }

    // 随机 2-5 秒后进行下一次物理转移
    const nextMoveDelay = Math.random() * 3000 + 2000;
    patrolTimeout = setTimeout(doPatrolMove, nextMoveDelay);
  }

  function returnHomeAndStop() {
    if (isDragging) return;

    const currentX = parseFloat(petContainer.style.left) || 0;
    const currentY = parseFloat(petContainer.style.top) || 0;
    const dx = initialHomeX - currentX;
    const dy = initialHomeY - currentY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    const sprite = petContainer.querySelector('.pet-sprite');
    
    if (distance < 20) {
      if (sprite) {
        sprite.classList.remove('pet-walk');
        sprite.classList.add('pet-idle');
      }
      return;
    }

    const duration = distance / 50;
    if (sprite) {
      sprite.style.transform = dx < 0 ? 'scaleX(-1)' : 'scaleX(1)';
      sprite.classList.remove('pet-idle');
      sprite.classList.add('pet-walk');
    }

    petContainer.style.transition = `left ${duration}s linear, top ${duration}s linear`;
    petContainer.style.left = `${initialHomeX}px`;
    petContainer.style.top = `${initialHomeY}px`;

    walkTimeout = setTimeout(() => {
      petContainer.style.transition = 'none';
      if (sprite) {
        sprite.classList.remove('pet-walk');
        sprite.classList.add('pet-idle');
      }
    }, duration * 1000);
  }

  function stopPatrol() {
    if (patrolTimeout) clearTimeout(patrolTimeout);
    if (walkTimeout) clearTimeout(walkTimeout);
    
    if (petContainer) {
      petContainer.style.transition = 'none'; // 强制移除 CSS 物理过渡
      const sprite = petContainer.querySelector('.pet-sprite');
      // 如果不是在被玩家强制拖拽，退化回待机状态
      if (sprite && !isDragging) {
         sprite.classList.remove('pet-walk');
         sprite.classList.add('pet-idle');
      }
    }
  }

  function doPatrolMove() {
    if (isDragging) return; // 玩家干预期间，AI 引擎被静默挂起
    
    const sprite = petContainer.querySelector('.pet-sprite');
    if (!sprite) return;

    // 抓取当前物理绝对坐标
    const currentX = parseFloat(petContainer.style.left) || 0;
    const currentY = parseFloat(petContainer.style.top) || 0;

    // 限制在视口内，随机漫游半径 ±400px (X轴) 与 ±200px (Y轴)
    const maxX = window.innerWidth - petContainer.offsetWidth;
    const maxY = window.innerHeight - petContainer.offsetHeight;
    
    const targetX = Math.max(0, Math.min(maxX, currentX + (Math.random() - 0.5) * 800));
    const targetY = Math.max(0, Math.min(maxY, currentY + (Math.random() - 0.5) * 400));

    // 根据欧几里得距离计算矢量耗时 (恒定步速 50px/s - 放慢移动速度以匹配碎步)
    const dx = targetX - currentX;
    const dy = targetY - currentY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    if (distance < 20) {
      startPatrol(); // 距离过短，直接忽略并进入下一个循环
      return;
    }
    const duration = distance / 50;

    // X轴镜像翻转机制 (假设原图猫咪面朝右)
    if (dx < 0) {
      sprite.style.transform = 'scaleX(-1)'; // 掉头向左
    } else {
      sprite.style.transform = 'scaleX(1)';  // 面朝右
    }

    // 状态变迁：Idle -> Walk
    sprite.classList.remove('pet-idle');
    sprite.classList.add('pet-walk');

    // 下发 CSS 动画指令
    petContainer.style.transition = `left ${duration}s linear, top ${duration}s linear`;
    petContainer.style.left = `${targetX}px`;
    petContainer.style.top = `${targetY}px`;

    // 等待走完后，状态变迁：Walk -> Idle
    walkTimeout = setTimeout(() => {
      petContainer.style.transition = 'none'; // 重置
      sprite.classList.remove('pet-walk');
      sprite.classList.add('pet-idle');
      startPatrol(); // 闭环循环
    }, duration * 1000);
  }

  // -------------------------
  // 玩家干预系统 (Drag & Drop)
  // -------------------------
  function initDrag(element) {
    let startX, startY, initialX, initialY;
    const sprite = element.querySelector('.pet-sprite');

    element.addEventListener('mousedown', (e) => {
      isDragging = true;
      stopPatrol(); // 强制覆盖 AI 引擎

      element.classList.add('dragging');
      if (sprite) {
        sprite.classList.remove('pet-idle');
        sprite.classList.add('pet-walk');
      }
      
      startX = e.clientX;
      startY = e.clientY;
      
      const rect = element.getBoundingClientRect();
      initialX = rect.left;
      initialY = rect.top;

      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      // 被捏起时根据移动方向动态翻转
      if (sprite) {
        sprite.style.transform = dx < 0 ? 'scaleX(-1)' : 'scaleX(1)';
      }

      let newX = initialX + dx;
      let newY = initialY + dy;

      const maxX = window.innerWidth - element.offsetWidth;
      const maxY = window.innerHeight - element.offsetHeight;
      
      newX = Math.max(0, Math.min(newX, maxX));
      newY = Math.max(0, Math.min(newY, maxY));

      element.style.left = `${newX}px`;
      element.style.top = `${newY}px`;
    });

    document.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        element.classList.remove('dragging');
        if (sprite) {
          sprite.classList.remove('pet-walk');
          sprite.classList.add('pet-idle');
        }
        resetAndStartPatrol(); // 释放后重启 AI 引擎并重置5分钟计时
      }
    });
  }

  function checkVisibility() {
    chrome.storage.local.get(['petVisible'], (result) => {
      const isVisible = result.petVisible !== false;
      if (petContainer) {
        petContainer.style.display = isVisible ? 'block' : 'none';
        if (isVisible) resetAndStartPatrol();
        else stopPatrol();
      }
    });
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'toggleVisibility') {
      if (petContainer) {
        petContainer.style.display = request.visible ? 'block' : 'none';
        if (request.visible) resetAndStartPatrol();
        else stopPatrol();
      }
    }
  });

  initPet();
})();
