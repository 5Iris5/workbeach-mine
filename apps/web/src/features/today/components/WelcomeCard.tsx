interface WelcomeCardProps {
  todoCount: number
  arrangementCount: number
  doneCount: number
  focusMinutes: number
}

export function WelcomeCard({
  todoCount,
  arrangementCount,
  doneCount,
  focusMinutes,
}: WelcomeCardProps) {
  return (
    <section className="hero-card">
      <div className="hero-copy">
        <div className="hero-eyebrow">YOUR PERSONAL WORKSPACE</div>
        <h1 className="hero-title">
          你好，同学。
          <br />
          今天也慢慢来。
        </h1>
        <p className="hero-subtitle">
          让学习有计划，科研有积累，创作有进度，生活有记录。
        </p>
        <div className="hero-stats">
          <span className="hero-stat-strong">{todoCount} 待办</span>
          <span className="hero-stat-strong">{arrangementCount} 安排</span>
          <span>{focusMinutes}m 专注</span>
          <span>{doneCount} 项已完成</span>
        </div>
      </div>
      <img
        className="hero-art"
        src="/flower-placeholder.svg"
        alt="装饰花朵插画"
      />
    </section>
  )
}
