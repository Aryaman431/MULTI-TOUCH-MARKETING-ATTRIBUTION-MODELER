'use client';

export interface PageHeaderProps {
  title: string;
  description: string;
}

export function PageHeader({ title, description }: PageHeaderProps) {
  return (
    <div className="mb-8">
      <h1 className="font-display text-3xl tracking-tight">{title}</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted">{description}</p>
    </div>
  );
}

export default PageHeader;
