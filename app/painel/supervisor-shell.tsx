import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutForm } from "@/app/components/sign-out-form";

const navigation = [
  { id: "dashboard", label: "Chamados", href: "/painel" },
  { id: "team", label: "Fila da equipe", href: "/chamados" },
  { id: "units", label: "Unidades", href: "/painel/cadastros/unidades" },
  { id: "locations", label: "Locais e QR Codes", href: "/painel/cadastros/locais" },
  { id: "employees", label: "Funcionários", href: "/painel/cadastros/funcionarios" },
  { id: "limits", label: "Limite de envios", href: "/painel/cadastros/limite-envios" },
] as const;

type NavigationId = (typeof navigation)[number]["id"];

export function SupervisorShell({
  name,
  children,
  active = "dashboard",
}: {
  name: string;
  children: ReactNode;
  active?: NavigationId;
}) {
  return (
    <div className="supervisor-layout">
      <aside className="supervisor-sidebar print:hidden">
        <Link href="/painel" className="supervisor-brand">
          Chamados
        </Link>
        <nav aria-label="Navegação do painel" className="supervisor-navigation">
          {navigation.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active === item.id ? "page" : undefined}
              className={active === item.id ? "is-active" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="supervisor-sidebar-user">
          <span>{name}</span>
          <SignOutForm />
        </div>
      </aside>

      <main className="supervisor-main">
        <header className="supervisor-topbar print:hidden">
          <details className="supervisor-mobile-menu">
            <summary>Menu do painel</summary>
            <nav aria-label="Navegação do painel">
              {navigation.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active === item.id ? "page" : undefined}
                  className={active === item.id ? "is-active" : undefined}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </details>
          <p>
            <span>Painel do supervisor</span>
            <small>Olá, {name}</small>
          </p>
          <div className="supervisor-mobile-signout">
            <SignOutForm />
          </div>
        </header>
        <div className="supervisor-content">{children}</div>
      </main>
    </div>
  );
}
