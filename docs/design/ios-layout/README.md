# iOS 版布局定稿（2026-12-03，老大选「按推荐」）

只做 iOS 版（iPhone / iPad / Mac=Designed for iPad），网页版不再维护。草稿对照见 docs/drafts/2026-12-01-iOS界面四选。

1. **后端设置拿掉（乙）**：「我」页不再显示后端地址、同步令牌、加入共同规划；同伴页不再显示共同规划。代码留在 `src/BackendSyncCard.tsx`、`src/CollaborationPanel.tsx`，等云同步做好再换成「邀请同伴」按钮。
2. **「更多」只留一个入口（甲）**：更多组的页面不再有顶部胶囊。iPad 横屏 / Mac 用侧栏子菜单切换；iPhone、iPad 竖屏从「更多」九宫格进，页头左上「‹ 更多」返回。行程、旅行本组的胶囊不变。
3. **宽屏装饰（乙）**：只留 2 个装饰（右侧一个、左下一个），总览的标题和路线在 ≥1024px 居中。iPad 竖屏装饰收进屏幕内，手机照旧贴边。
4. **投票按城市（甲）**：同伴页「住哪家酒店」按城市分小标题（城市 · 第几天），城市来自收藏酒店时选的「城市」（`meta.city`），没选就按名字里的城市名猜，猜不到归「其他」。

![iPad 总览](v-ipad-overview.png) ![iPhone 预算](v-phone-budget.png) ![iPhone 同伴](v-phone-group.png)
