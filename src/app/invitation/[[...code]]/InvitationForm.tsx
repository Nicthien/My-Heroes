"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import AuthFrame, { authErrorClass, authInputClass, authLabelClass, authPrimaryButtonClass } from "@/components/auth/AuthFrame";
import LanguageSelect from "@/components/i18n/LanguageSelect";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { TranslationKey } from "@/lib/i18n/translate";

const ERRORS: Record<string, TranslationKey> = {
  code: "invitation.error.code",
  name: "invitation.error.name",
  secret: "invitation.error.secret",
  taken: "invitation.error.taken",
  too_many: "invitation.error.tooMany",
};

const noSubscription = () => () => {};

export function InvitationForm({ invitationCode }: { invitationCode: string }) {
  const { t, locale, setLocale } = useI18n();
  const [code, setCode] = useState(invitationCode);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);

  // Until the page has loaded, what is typed would be erased, and the button would only send
  // the browser back here with an empty form.
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);

  const join = async (event: FormEvent) => {
    event.preventDefault();
    setJoining(true);
    setError(null);
    try {
      const response = await fetch("/invitation/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, name, secret }),
      });
      if (response.ok) {
        window.location.assign("/dashboard");
        return;
      }
      const data = await response.json().catch(() => null) as { error?: string } | null;
      setError(ERRORS[data?.error ?? ""] ?? "invitation.error.other");
    } catch (joinError) {
      console.error(joinError);
      setError("invitation.error.other");
    }
    setJoining(false);
  };

  return (
    <AuthFrame title={t("invitation.title")} subtitle={t("invitation.subtitle")}>
      {error && <div role="alert" className={authErrorClass}>{t(error)}</div>}
      <form onSubmit={join}>
        <fieldset disabled={!ready} className="space-y-4">
          {!invitationCode && (
            <div>
              <label htmlFor="invitation-code" className={authLabelClass}>{t("invitation.code")}</label>
              <input id="invitation-code" value={code} onChange={(event) => setCode(event.target.value)} className={authInputClass} autoComplete="off" />
              <p className="mt-1 text-xs leading-5 text-amber-100/60">{t("invitation.codeHint")}</p>
            </div>
          )}
          <div>
            <label htmlFor="invitation-name" className={authLabelClass}>{t("invitation.name")}</label>
            <input id="invitation-name" value={name} onChange={(event) => setName(event.target.value)} className={authInputClass} autoComplete="nickname" minLength={2} maxLength={24} required />
          </div>
          <div>
            <label htmlFor="invitation-secret" className={authLabelClass}>{t("invitation.secret")}</label>
            <input id="invitation-secret" type="password" value={secret} onChange={(event) => setSecret(event.target.value)} className={authInputClass} autoComplete="current-password" minLength={4} required />
            <p className="mt-1 text-xs leading-5 text-amber-100/60">{t("invitation.secretHint")}</p>
          </div>
          <button type="submit" disabled={joining} className={authPrimaryButtonClass}>
            {joining ? t("invitation.joining") : t("invitation.join")}
          </button>
        </fieldset>
      </form>
      <div className="mt-4">
        <LanguageSelect value={locale} onChange={setLocale} />
      </div>
    </AuthFrame>
  );
}
