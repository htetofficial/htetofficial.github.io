/**
 * Htet Official — Telegram Mini App (TMA) & WebApp Engine
 * Seamless integration for Telegram iOS, Android, Desktop, and Web
 * Supports Theme Sync, Native BackButton, MainButton, SettingsButton, VerticalSwipesControl,
 * Haptics, CloudStorage, Safe-Area & Instant View Sharing
 */

(function() {
  'use strict';

  var tg = (typeof window !== 'undefined' && window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;
  var isRealTelegramApp = Boolean(tg && (tg.initData || (tg.platform && tg.platform !== 'unknown')));

  var TelegramMiniApp = {
    isAvailable: isRealTelegramApp,
    user: (isRealTelegramApp && tg.initDataUnsafe && tg.initDataUnsafe.user) ? tg.initDataUnsafe.user : null,
    platform: (tg && tg.platform) ? tg.platform : 'unknown',
    version: (tg && tg.version) ? tg.version : 'unknown',
    colorScheme: (tg && tg.colorScheme) ? tg.colorScheme : 'light',

    init: function() {
      if (!isRealTelegramApp) {
        // Not running inside Telegram Mini App — do not alter browser theme/DOM
        return;
      }

      try {
        // 1. Mark DOM root
        document.documentElement.classList.add('telegram-webapp');
        if (document.body) document.body.classList.add('telegram-webapp');

        // 2. Expand viewport to 100% height (eliminates initial sheet swipe threshold)
        if (typeof tg.expand === 'function') {
          tg.expand();
        }

        // 3. Disable vertical swipes to prevent accidental dismissal while scrolling reading articles (Telegram 7.7+)
        if (tg.isVersionAtLeast && tg.isVersionAtLeast('7.7') && typeof tg.disableVerticalSwipes === 'function') {
          try {
            tg.disableVerticalSwipes();
          } catch (e) {}
        }

        // 4. Request full-screen display for immersive reader experience (Telegram 8.0+)
        if (tg.isVersionAtLeast && tg.isVersionAtLeast('8.0') && typeof tg.requestFullscreen === 'function') {
          try {
            tg.requestFullscreen();
          } catch (e) {}
        }

        // 5. Enable closing confirmation to prevent accidental swipe dismissals
        if (typeof tg.enableClosingConfirmation === 'function') {
          tg.enableClosingConfirmation();
        }

        // 6. Synchronize Theme & Colors with Telegram
        this.syncTheme();
        if (typeof tg.onEvent === 'function') {
          tg.onEvent('themeChanged', function() {
            TelegramMiniApp.syncTheme();
          });
          tg.onEvent('viewportChanged', function() {
            if (!tg.isExpanded && typeof tg.expand === 'function') {
              tg.expand();
            }
          });
        }

        // 7. Setup Native BackButton Navigation
        this.setupBackButton();

        // 8. Setup Native SettingsButton
        this.setupSettingsButton();

        // 9. Setup Haptic Feedback on interactive elements
        this.bindHaptics();

        // 10. Inject Telegram Safe-Area CSS Variables & Mini App Network Badge
        this.applySafeAreaStyles();

        // 11. Personalize greeting if user is known
        this.displayUserBadge();

        // 12. Render Mini App VPN Node indicator
        this.renderNodeIndicator();

        // 13. Notify Telegram the WebApp is ready
        if (typeof tg.ready === 'function') {
          tg.ready();
        }

        // 14. Authenticate Mini App initData against Htet Backend cleanly (if running on web)
        this.authenticateBackend();

        console.log('[Htet Mini App] Telegram WebApp initialized:', {
          platform: this.platform,
          version: this.version,
          user: this.user ? (this.user.username || this.user.first_name) : 'guest'
        });
      } catch (err) {
        console.warn('[Htet Mini App] Init error:', err);
      }
    },

    /**
     * Synchronize site theme with Telegram themeParams & colorScheme
     */
    syncTheme: function() {
      if (!tg) return;

      var scheme = tg.colorScheme || 'light';
      var currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
      var isDark = (scheme === 'dark');

      // If user hasn't manually picked a theme in Telegram, sync safely with window.Theme
      var themeCtrl = window.ThemeManager || window.Theme;
      var hasCustomSaved = false;
      try { hasCustomSaved = !!localStorage.getItem('site_theme'); } catch (e) {}
      if (!hasCustomSaved) {
        if (isDark && currentTheme !== 'dark' && currentTheme !== 'amoled') {
          if (themeCtrl && typeof themeCtrl.setTheme === 'function') {
            themeCtrl.setTheme('dark', true);
          } else {
            document.documentElement.setAttribute('data-theme', 'dark');
            document.documentElement.classList.add('dark');
            if (document.body) document.body.classList.add('dark');
          }
        } else if (!isDark && (currentTheme === 'dark' || currentTheme === 'amoled')) {
          if (themeCtrl && typeof themeCtrl.setTheme === 'function') {
            themeCtrl.setTheme('light', true);
          } else {
            document.documentElement.setAttribute('data-theme', 'light');
            document.documentElement.classList.remove('dark');
            if (document.body) document.body.classList.remove('dark');
          }
        }
      }

      // Update Telegram header & background color to Japanese Editorial tones
      try {
        var headerColor = isDark ? '#141312' : '#FAF8F5';
        var bgColor = isDark ? '#121110' : '#FAF8F5';

        if (typeof tg.setHeaderColor === 'function') {
          tg.setHeaderColor(headerColor);
        }
        if (typeof tg.setBackgroundColor === 'function') {
          tg.setBackgroundColor(bgColor);
        }
        if (typeof tg.setBottomBarColor === 'function') {
          tg.setBottomBarColor(headerColor);
        }
      } catch (e) {}
    },

    /**
     * Setup Telegram's Native BackButton for subpages and modals
     */
    setupBackButton: function() {
      if (!tg || !tg.BackButton) return;

      var path = window.location.pathname.split('/').pop() || 'index.html';
      var isRoot = (path === '' || path === 'index.html');

      // If on a subpage or reader, show Telegram BackButton
      if (!isRoot) {
        tg.BackButton.show();
      } else {
        tg.BackButton.hide();
      }

      // Handle BackButton click
      tg.BackButton.onClick(function() {
        TelegramMiniApp.haptic('light');

        // Check if any open modals or drawers exist
        var modalSelectors = [
          '#journal-reader-modal.is-open',
          '#spotlight-modal:not(.hidden)',
          '#mobile-menu-drawer.is-open',
          '#libre-settings-modal:not(.hidden)',
          '#reading-settings-modal:not(.hidden)'
        ];

        for (var i = 0; i < modalSelectors.length; i++) {
          var openModal = document.querySelector(modalSelectors[i]);
          if (openModal) {
            // Close modal
            if (openModal.id === 'mobile-menu-drawer' && window.MobileMenu) {
              window.MobileMenu.close();
              return;
            }
            if (openModal.id === 'spotlight-modal') {
              openModal.classList.add('hidden');
              return;
            }
            if (openModal.id === 'journal-reader-modal' && window.JournalApp) {
              window.JournalApp.closeModal();
              return;
            }
            openModal.classList.add('hidden');
            return;
          }
        }

        // If on article.html, navigate back to articles or index
        if (path === 'article.html') {
          if (document.referrer && document.referrer.indexOf(window.location.host) !== -1) {
            window.history.back();
          } else {
            window.location.href = 'articles.html';
          }
          return;
        }

        // If on another subpage, navigate to index.html
        if (!isRoot) {
          if (window.history.length > 1 && document.referrer && document.referrer.indexOf(window.location.host) !== -1) {
            window.history.back();
          } else {
            window.location.href = 'index.html';
          }
        }
      });
    },

    /**
     * Setup Telegram Native SettingsButton in top bar
     */
    setupSettingsButton: function() {
      if (!tg || (tg.isVersionAtLeast && !tg.isVersionAtLeast('7.0')) || !tg.SettingsButton || typeof tg.SettingsButton.show !== 'function') return;

      try {
        tg.SettingsButton.show();
        tg.SettingsButton.onClick(function() {
          TelegramMiniApp.haptic('medium');
          var modal = document.getElementById('reading-settings-modal') || document.getElementById('libre-settings-modal');
          if (modal) {
            modal.classList.remove('hidden');
          } else if (window.ThemeManager && typeof window.ThemeManager.toggleModal === 'function') {
            window.ThemeManager.toggleModal();
          }
        });
      } catch (e) {}
    },

    /**
     * Haptic feedback helper
     * @param {'light'|'medium'|'heavy'|'rigid'|'soft'|'selection'|'success'|'warning'|'error'} style
     */
    haptic: function(style) {
      if (!tg || !tg.HapticFeedback) return;
      try {
        if (style === 'selection') {
          tg.HapticFeedback.selectionChanged();
        } else if (style === 'success' || style === 'warning' || style === 'error') {
          tg.HapticFeedback.notificationOccurred(style);
        } else {
          tg.HapticFeedback.impactOccurred(style || 'light');
        }
      } catch (e) {}
    },

    /**
     * Bind haptic feedback to buttons and interactive cards
     */
    bindHaptics: function() {
      if (!tg || !tg.HapticFeedback) return;

      document.addEventListener('click', function(e) {
        var target = e.target.closest('button, .nav-link-pill, .drawer-nav-item, .dict-tab-btn, .touch-target, a[href]');
        if (target) {
          TelegramMiniApp.haptic('light');
        }
      }, { passive: true });
    },

    /**
     * Apply Telegram Safe-Area CSS variables
     */
    applySafeAreaStyles: function() {
      var style = document.createElement('style');
      style.id = 'telegram-webapp-safe-area';
      style.textContent = [
        ':root {',
        '  --tg-viewport-height: 100vh;',
        '  --tg-viewport-stable-height: 100vh;',
        '}',
        'html.telegram-webapp body {',
        '  padding-bottom: env(safe-area-inset-bottom, 16px);',
        '  overscroll-behavior-y: contain;',
        '}',
        'html.telegram-webapp .tg-hide { display: none !important; }',
        'html.telegram-webapp .tg-only { display: block !important; }',
        '.tg-user-greeting {',
        '  display: inline-flex;',
        '  align-items: center;',
        '  gap: 6px;',
        '  padding: 4px 10px;',
        '  border-radius: 9999px;',
        '  font-size: 11px;',
        '  background: rgba(42, 171, 238, 0.12);',
        '  color: #2AABEE;',
        '  border: 1px solid rgba(42, 171, 238, 0.3);',
        '}',
        '.tg-node-badge {',
        '  display: inline-flex;',
        '  align-items: center;',
        '  gap: 5px;',
        '  font-size: 10.5px;',
        '  padding: 2px 8px;',
        '  border-radius: 9999px;',
        '  background: rgba(16, 185, 129, 0.1);',
        '  color: #059669;',
        '  border: 1px solid rgba(16, 185, 129, 0.25);',
        '}'
      ].join('\n');
      document.head.appendChild(style);
    },

    /**
     * Display subtle Telegram user greeting pill if user info exists
     */
    displayUserBadge: function() {
      if (!this.user) return;

      var name = this.user.first_name || (this.user.username ? '@' + this.user.username : 'User');
      var greetingContainers = document.querySelectorAll('.telegram-greeting-slot');

      greetingContainers.forEach(function(el) {
        el.innerHTML = '<span class="tg-user-greeting"><i class="ri-telegram-fill"></i><span>မင်္ဂလာပါ ' + escapeHtml(name) + '</span></span>';
      });
    },

    /**
     * Render node indicator inside Telegram Mini App
     */
    renderNodeIndicator: function() {
      var isVercel = window.location.hostname.indexOf('vercel.app') !== -1;
      var slots = document.querySelectorAll('.telegram-node-slot');

      slots.forEach(function(slot) {
        if (isVercel) {
          slot.innerHTML = '<span class="tg-node-badge"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span><span>VPN မလို Direct Node (Vercel)</span></span>';
        } else {
          slot.innerHTML = '<span class="tg-node-badge"><span class="w-1.5 h-1.5 rounded-full bg-blue-500"></span><span>Edge CDN Node</span></span>';
        }
      });
    },

    /**
     * Telegram CloudStorage Helpers (persistent across devices)
     */
    saveCloudItem: function(key, value, callback) {
      if (tg && tg.CloudStorage && typeof tg.CloudStorage.setItem === 'function') {
        tg.CloudStorage.setItem(key, String(value), function(err, result) {
          if (callback) callback(err, result);
        });
      } else {
        try {
          localStorage.setItem('tg_cloud_' + key, String(value));
          if (callback) callback(null, true);
        } catch (e) {
          if (callback) callback(e, false);
        }
      }
    },

    getCloudItem: function(key, callback) {
      if (tg && tg.CloudStorage && typeof tg.CloudStorage.getItem === 'function') {
        tg.CloudStorage.getItem(key, function(err, value) {
          if (callback) callback(err, value);
        });
      } else {
        try {
          var val = localStorage.getItem('tg_cloud_' + key);
          if (callback) callback(null, val);
        } catch (e) {
          if (callback) callback(e, null);
        }
      }
    },

    /**
     * Configure Telegram native MainButton
     * @param {Object} opts { text, onClick, color, textColor, isVisible }
     */
    setMainButton: function(opts) {
      if (!tg || !tg.MainButton) return;

      if (!opts || !opts.isVisible) {
        tg.MainButton.hide();
        return;
      }

      if (opts.text) tg.MainButton.setText(opts.text);
      if (opts.color) tg.MainButton.setParams({ color: opts.color, text_color: opts.textColor || '#ffffff' });

      if (opts.onClick) {
        tg.MainButton.offClick(this._mainButtonClick);
        this._mainButtonClick = function() {
          TelegramMiniApp.haptic('medium');
          opts.onClick();
        };
        tg.MainButton.onClick(this._mainButtonClick);
      }

      tg.MainButton.show();
      tg.MainButton.enable();
    },

    hideMainButton: function() {
      if (tg && tg.MainButton) {
        tg.MainButton.hide();
      }
    },

    /**
     * Share article or page to Telegram chat with Instant View compatibility
     * @param {string} title
     * @param {string} url
     * @param {string} [ivRhash] Optional Instant View template hash
     */
    shareArticle: function(title, url, ivRhash) {
      this.haptic('medium');
      var shareUrl = url || window.location.href;

      // If IV rhash provided, construct Instant View url
      if (ivRhash) {
        shareUrl = 'https://t.me/iv?url=' + encodeURIComponent(shareUrl) + '&rhash=' + ivRhash;
      }

      var text = (title ? title + '\n\n' : '') + 'ထက် (Htet) ၏ တရားဝင် စာဖတ်ခန်း (VPN မလို)\n' + shareUrl;
      var tgIntentUrl = 'https://t.me/share/url?url=' + encodeURIComponent(shareUrl) + '&text=' + encodeURIComponent(text);

      if (tg && typeof tg.openTelegramLink === 'function') {
        tg.openTelegramLink(tgIntentUrl);
      } else {
        window.open(tgIntentUrl, '_blank', 'noopener,noreferrer');
      }
    },

    /**
     * Open external link via Telegram safe handler
     */
    openLink: function(url) {
      if (tg && typeof tg.openLink === 'function') {
        tg.openLink(url);
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    },

    authenticateBackend: async function() {
      if (!tg || !tg.initData || typeof fetch !== 'function') return null;
      try {
        var apiBase = (window.HtetData && typeof window.HtetData.getApiBase === 'function') ? window.HtetData.getApiBase() : 'https://htet.uk';
        var res = await fetch(apiBase + '/api/reader/telegram/webapp-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ initData: tg.initData })
        });
        if (!res.ok) return null;
        var json = await res.json();
        if (json && json.ok && json.profile) {
          window.dispatchEvent(new CustomEvent('htet:reader-profile', { detail: json.profile }));
          return json.profile;
        }
      } catch (e) {}
      return null;
    }
  };

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Auto-initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      TelegramMiniApp.init();
    });
  } else {
    TelegramMiniApp.init();
  }

  // Export to global scope
  window.TelegramMiniApp = TelegramMiniApp;
})();
