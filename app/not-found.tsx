"use client";

import { useRouter } from "next/navigation";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useTranslation } from "@/app/lib/use-translation";

/** Root 404 page for unknown routes and notFound() calls. It renders inside the app shell. */
export default function NotFound() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <SpaceBetween size="l">
      <Header variant="h1" description={t("notFound.description")}>{t("notFound.title")}</Header>
      <Container>
        <SpaceBetween size="m">
          <Box variant="p">{t("notFound.body")}</Box>
          <Box>
            <Button
              variant="primary"
              href="/"
              onFollow={(event) => { event.preventDefault(); router.push("/"); }}
            >
              {t("notFound.backToDashboard")}
            </Button>
          </Box>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
