export default function Template({ children }: { children: React.ReactNode }) {
  // 路由切换时模板重新挂载，内容区可以独立于导航栏播放进场动画。
  return <div className="page-enter">{children}</div>;
}
