import type { ReactNode } from "react";

export type AppFooterProps = {
  copyrightText: string;
  children?: ReactNode;
};

export default function AppFooter({ copyrightText, children }: AppFooterProps) {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-slate-950 px-6 py-8 text-center text-sm text-slate-200">
      <p>{copyrightText}</p>
      {children}
    </footer>
  );
}
