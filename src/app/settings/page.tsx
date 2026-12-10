import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/auth";
import { Icon } from "@/components/icon";
import { Avatar, Button, Skeleton } from "@/components/ui";
import { getHomeCurrency } from "@/data/settings";
import { requireOwner } from "@/lib/auth-guard";
import { currencyInfo, currencyOptions } from "@/lib/currencies";
import { version } from "../../../package.json";
import { CurrencyPicker } from "./currency-picker";
import styles from "./settings.module.css";

export const metadata: Metadata = { title: "Settings · Globetrotter" };

async function signOutAction() {
  "use server";
  await signOut({ redirectTo: "/sign-in" });
}

async function HomeCurrency() {
  const code = await getHomeCurrency();
  return <CurrencyPicker current={currencyInfo(code)} options={currencyOptions()} />;
}

async function Account() {
  const user = await requireOwner();
  const name = user.name?.trim() || user.email!;
  return (
    <div className="row" style={{ gap: 12 }}>
      <Avatar person={{ name, isMe: true }} large />
      <div className="col sp" style={{ minWidth: 0 }}>
        <strong className={styles.truncate}>{name}</strong>
        <span className={`small muted ${styles.truncate}`}>{user.email} · Google</span>
      </div>
    </div>
  );
}

/** App settings (F32, P-AppSettings). */
export default function SettingsPage() {
  return (
    <div className={styles.screen}>
      <header className="topbar">
        <Link className="iconbtn" href="/" aria-label="Back">
          <Icon name="chevronLeft" />
        </Link>
        <h1 className="h3 sp" style={{ fontSize: 17 }}>
          Settings
        </h1>
      </header>

      <main className={styles.body}>
        <h2 className="lbl">Money</h2>
        <Suspense fallback={<Skeleton width="100%" height={60} />}>
          <HomeCurrency />
        </Suspense>
        <p className="small muted" style={{ margin: "0 4px" }}>
          Totals and travel stats convert to this currency using each day’s rate.
        </p>

        <h2 className="lbl" style={{ marginTop: 10 }}>
          Account
        </h2>
        <div className="card col" style={{ padding: 14, gap: 12 }}>
          <Suspense fallback={<Skeleton width="100%" height={48} />}>
            <Account />
          </Suspense>
          <form action={signOutAction}>
            <Button type="submit" variant="dangerline" block>
              Sign out
            </Button>
          </form>
        </div>

        <p className="tiny muted" style={{ margin: "6px 4px 0", textAlign: "center" }}>
          Globetrotter · private app · v{version}
        </p>
      </main>
    </div>
  );
}
