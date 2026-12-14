// 启动时同步监听，以最后一次 onShow 为准，跳转成功并不代表已从侧边栏返回。
const sidebar = {
  supported: false,
  returned: false,
  open(fail) {
    tt.navigateToScene({ scene: 'sidebar', fail });
  },
};
const show = require('./play.js')(tt, require('./sim.js'), sidebar);
tt.onShow(options => {
  sidebar.returned = options.launch_from === 'homepage' && options.location === 'sidebar_card';
  show();
});
if (tt.checkScene && tt.navigateToScene) {
  tt.checkScene({
    scene: 'sidebar',
    success(res) {
      sidebar.supported = !!res.isExist;
      show();
    },
  });
}
