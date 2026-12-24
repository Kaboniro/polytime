// The heading strip every public page opens with, matching the Timeline's
// toolbar: a bold title, optional one-line description, and optional
// controls on the right (`actions`), over a hairline rule.
export default function PageHeader({ title, description, actions, as: Tag = "h1", children, className = "" }) {
  return (
    <div className={`mb-6 ${className}`}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <Tag className="text-[28px] font-medium leading-tight tracking-tight text-ink">{title}</Tag>
          {description && <p className="mt-1 max-w-[70ch] text-sm text-neutral-500">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
