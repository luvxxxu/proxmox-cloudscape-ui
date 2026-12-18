"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Icon from "@cloudscape-design/components/icon";
import Input from "@cloudscape-design/components/input";
import Link from "@cloudscape-design/components/link";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { spaceScaledS, spaceScaledXl } from "@cloudscape-design/design-tokens";
import { useSettings } from "@/app/components/settings-context";
import { formatMessage } from "@/app/components/collection-states";
import { answerWebAuthn, type WebAuthnChallenge } from "@/app/lib/webauthn-client";
import { useTranslation } from "@/app/lib/use-translation";

/** Built-in realms shown until the server reports the configured realms. Realm names are product names. */
const REALM_OPTIONS: ReadonlyArray<SelectProps.Option> = [
  { label: "Linux PAM", value: "pam" },
  { label: "Proxmox VE Authentication", value: "pve" },
];

const PVE_DOCS_URL = "https://pve.proxmox.com/pve-docs/";
const PVE_API_URL = "https://pve.proxmox.com/pve-docs/api-viewer/index.html";
const PVE_FORUM_URL = "https://forum.proxmox.com/";

const FACTOR_LABEL_KEYS: Record<string, string> = {
  totp: "auth.methodTotp",
  recovery: "auth.methodRecovery",
  webauthn: "auth.methodWebauthn",
  yubico: "auth.methodYubico",
};

interface LoginResponse {
  error?: string;
  secondFactorRequired?: boolean;
  methods?: string[];
  webauthn?: WebAuthnChallenge;
}

interface FieldErrors { username?: string; password?: string; otp?: string }

/**
 * Sign-in page. It renders without the app shell, so it provides its own centered layout on the
 * page background, the product identity, and a small footer.
 */
export default function LoginPage() {
  const { t } = useTranslation();
  const { language, update } = useSettings();
  const searchParams = useSearchParams();
  const [username, setUsername] = useState("");
  const realmTouched = useRef(false);
  const [realmOptions, setRealmOptions] = useState<ReadonlyArray<SelectProps.Option>>(REALM_OPTIONS);
  const [methods, setMethods] = useState<string[]>([]);
  const [factor, setFactor] = useState<SelectProps.Option | null>(null);
  const [otp, setOtp] = useState("");
  const [webauthn, setWebauthn] = useState<WebAuthnChallenge | null>(null);
  const [openIdRealms, setOpenIdRealms] = useState<string[]>([]);
  const [password, setPassword] = useState("");
  const [realm, setRealm] = useState<SelectProps.Option>(REALM_OPTIONS[0]!);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const submitting = useRef(false);
  const [error, setError] = useState<string | null>(() => searchParams.get("openid") === "failed" ? t("auth.openIdFailed") : null);
  const [notice, setNotice] = useState<string | null>(() => searchParams.get("expired") === "1" ? t("auth.sessionExpired") : null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/auth/realms", { signal: controller.signal, cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const json = await response.json();
      if (!Array.isArray(json.data)) return;
      const options = json.data.filter((item: { realm?: unknown }) => typeof item.realm === "string")
        .map((item: { realm: string; comment?: string; type?: string; default?: number }) => ({
          label: item.comment || item.realm, value: item.realm,
          description: item.type,
        }));
      if (!controller.signal.aborted && options.length) {
        const defaultRealm = json.data.find((item: { default?: number }) => item.default);
        if (!realmTouched.current && defaultRealm) setRealm(options.find((option: SelectProps.Option) => option.value === defaultRealm.realm) ?? options[0]);
        setRealmOptions(options); setOpenIdRealms(json.data.filter((item: { type?: string }) => item.type === "openid").map((item: { realm: string }) => item.realm)); }
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  const openId = !methods.length && openIdRealms.includes(realm.value || "");

  const validate = (): FieldErrors => {
    if (methods.length) return factor?.value !== "webauthn" && !otp.trim() ? { otp: t("auth.codeRequired") } : {};
    if (openId) return {};
    return {
      ...(username.trim() ? {} : { username: t("auth.usernameRequired") }),
      ...(password ? {} : { password: t("auth.passwordRequired") }),
    };
  };

  const handleSubmit = async () => {
    if (submitting.current) return;
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    submitting.current = true;
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      if (openId) {
        const result = await fetch("/api/auth/openid", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ realm: realm.value }) });
        const data = await result.json();
        if (!result.ok || !data.url) throw new Error(data.error || t("auth.openIdFailedShort"));
        window.location.assign(data.url);
        return;
      }
      const verification = factor?.value === "webauthn" && webauthn ? await answerWebAuthn(webauthn) : otp;
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(methods.length ? { otp: verification, factor: factor?.value } : { username, password, realm: realm.value }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as LoginResponse;
        throw new Error(data.error ?? t("auth.loginFailed"));
      }

      const data = await response.json() as LoginResponse;
      if (data.secondFactorRequired && data.methods?.length) {
        setPassword("");
        setMethods(data.methods);
        setWebauthn(data.webauthn || null);
        setFactor({ label: factorLabel(data.methods[0]), value: data.methods[0] });
        return;
      }
      // A successful sign-in starts a fresh AuthProvider and clears the previous account's client cache.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t("auth.loginFailed"));
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  function factorLabel(method: string) {
    const key = FACTOR_LABEL_KEYS[method];
    return key ? t(key) : method;
  }

  const backToSignIn = () => { setMethods([]); setOtp(""); setError(null); setFieldErrors({}); };
  const otherLanguage = language === "ko" ? { value: "en" as const, label: "English" } : { value: "ko" as const, label: "한국어" };

  // Fields go directly into SpaceBetween (not fragments) so each one gets the standard form spacing.
  const signInFields = (
    <SpaceBetween size="l">
      {!openId && (
        <FormField label={t("auth.username")} errorText={fieldErrors.username}>
          <Input
            disabled={loading}
            value={username}
            placeholder={t("auth.usernamePlaceholder")}
            autoComplete="username"
            autoFocus
            onChange={({ detail }) => { setUsername(detail.value); if (fieldErrors.username) setFieldErrors((current) => ({ ...current, username: undefined })); }}
          />
        </FormField>
      )}
      {!openId && (
        <FormField label={t("auth.password")} errorText={fieldErrors.password}>
          <Input
            disabled={loading}
            value={password}
            type="password"
            placeholder={t("auth.passwordPlaceholder")}
            autoComplete="current-password"
            onChange={({ detail }) => { setPassword(detail.value); if (fieldErrors.password) setFieldErrors((current) => ({ ...current, password: undefined })); }}
          />
        </FormField>
      )}
      <FormField label={t("auth.realm")} description={openId ? t("auth.openIdInfo") : undefined}>
        <Select
          disabled={loading}
          selectedOption={realm}
          options={realmOptions}
          onChange={({ detail }) => { realmTouched.current = true; setRealm(detail.selectedOption); setFieldErrors({}); }}
        />
      </FormField>
    </SpaceBetween>
  );

  const verifyFields = (
    <SpaceBetween size="l">
      <FormField label={t("auth.verificationMethod")}>
        <Select
          disabled={loading}
          selectedOption={factor}
          options={methods.map((method) => ({ label: factorLabel(method), value: method }))}
          onChange={({ detail }) => { setFactor(detail.selectedOption); setFieldErrors({}); }}
        />
      </FormField>
      {factor?.value === "webauthn"
        ? <Alert type="info">{t("auth.webauthnInfo")}</Alert>
        : (
          <FormField label={t("auth.verificationCode")} errorText={fieldErrors.otp}>
            <Input
              disabled={loading}
              value={otp}
              placeholder={t("auth.verificationCodePlaceholder")}
              autoFocus
              autoComplete="one-time-code"
              onChange={({ detail }) => { setOtp(detail.value); if (fieldErrors.otp) setFieldErrors({}); }}
            />
          </FormField>
        )}
    </SpaceBetween>
  );

  return (
    <Box padding={{ horizontal: "l", bottom: "xxxl" }}>
      {/* Layout only: a narrow, centered column below the top of the viewport. */}
      <div style={{ maxWidth: 400, margin: "0 auto", paddingTop: "12vh" }}>
        <SpaceBetween size="xl">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: spaceScaledS }}>
            <Icon url="/logo.svg" size="big" alt="" />
            <Box variant="span" fontSize="heading-xl" fontWeight="bold" color="text-label">{t("auth.productName")}</Box>
          </div>
          <Container
            header={
              <Header variant="h1" description={methods.length ? t("auth.verifyDescription") : t("auth.signInDescription")}>
                {methods.length ? t("auth.verifyTitle") : t("auth.signIn")}
              </Header>
            }
          >
            <form noValidate onSubmit={(event) => { event.preventDefault(); void handleSubmit(); }}>
              <Form variant="embedded">
                <SpaceBetween size="l">
                  {notice && <Alert type="info">{notice}</Alert>}
                  {error && <Alert type="error" header={t("auth.errorHeader")}>{error}</Alert>}
                  {methods.length ? verifyFields : signInFields}
                  <SpaceBetween size="xs">
                    <Button variant="primary" formAction="submit" fullWidth loading={loading}>
                      {methods.length ? t("auth.verify") : t("auth.signIn")}
                    </Button>
                    {methods.length > 0 && (
                      <Button variant="link" formAction="none" fullWidth disabled={loading} onClick={backToSignIn}>{t("auth.backToSignIn")}</Button>
                    )}
                  </SpaceBetween>
                </SpaceBetween>
              </Form>
            </form>
          </Container>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: spaceScaledXl }}>
            <Link href={PVE_DOCS_URL} external target="_blank" fontSize="body-s" externalIconAriaLabel={t("auth.opensInNewTab")}>{t("auth.documentation")}</Link>
            <Link href={PVE_API_URL} external target="_blank" fontSize="body-s" externalIconAriaLabel={t("auth.opensInNewTab")}>{t("auth.apiReference")}</Link>
            <Link href={PVE_FORUM_URL} external target="_blank" fontSize="body-s" externalIconAriaLabel={t("auth.opensInNewTab")}>{t("auth.forum")}</Link>
            <Link
              fontSize="body-s"
              ariaLabel={formatMessage(t("auth.switchLanguage"), { language: otherLanguage.label })}
              onFollow={(event) => { event.preventDefault(); update("language", otherLanguage.value); }}
            >
              <span lang={otherLanguage.value}>{otherLanguage.label}</span>
            </Link>
          </div>
        </SpaceBetween>
      </div>
    </Box>
  );
}
