interface StepHeadingProps {
  title: string
  subtitle?: string
}

export function StepHeading({ title, subtitle }: StepHeadingProps) {
  return (
    <div className="mb-6">
      <h2 className="text-[28px] font-extrabold leading-[1.15] tracking-tight text-ink [text-wrap:balance] sm:text-[32px]">
        {title}
      </h2>
      {subtitle && <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{subtitle}</p>}
    </div>
  )
}
