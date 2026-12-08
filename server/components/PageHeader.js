// The heading strip every public page opens with, matching the Timeline's
// toolbar: a bold title, optional one-line description, and optional
// controls on the right (`actions`), over a hairline rule.
export default function PageHeader({ title, description, actions, as: Tag = "h1", children, className = "" }) {
  return (
    <div className={`mb-6 border-b border-neutral-800 pb-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <Tag className="text-2xl font-black tracking-tight text-ink">{title}</Tag>
          {description && <p className="mt-1 max-w-[70ch] text-sm font-semibold text-neutral-400">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
