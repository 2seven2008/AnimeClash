"use client";
import { ShowcaseCharacter } from "@anime-rank/shared";
import { motion, useReducedMotion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo } from "react";
import { CardBack, CharacterCard } from "@/components/CharacterCard";
import { GuestStart } from "@/components/GuestStart";
import { HomeMenu } from "@/components/HomeMenu";
import { Logo } from "@/components/Logo";
import { roomPath } from "@/lib/routes";
import { useGame } from "@/stores/game";

/** Código vindo de um link de convite (/?sala=CODIGO), já higienizado. */
function useInviteCode(): string | null {
  const raw = useSearchParams().get("sala");
  const code = raw
    ?.replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, 12);
  return code || null;
}

/** Três cartas da vitrine flutuando atrás do "VS". Sem atributos: só dados públicos. */
function CardFan() {
  const reduce = useReducedMotion();
  const showcase = useGame((s) => s.showcase);
  const loadShowcase = useGame((s) => s.loadShowcase);
  useEffect(() => {
    loadShowcase();
  }, [loadShowcase]);
  const picks = useMemo<(ShowcaseCharacter | null)[]>(() => {
    if (!showcase.length) return [null, null];
    const strong = showcase.filter((c) =>
      ["mitico", "secreto"].includes(c.rarity),
    );
    const src = strong.length >= 2 ? strong : showcase;
    const a = src[Math.floor(Math.random() * src.length)];
    let b = src[Math.floor(Math.random() * src.length)];
    if (b === a && src.length > 1) b = src[(src.indexOf(a) + 1) % src.length];
    return [a, b];
  }, [showcase]);

  return (
    <div
      className="relative flex items-center justify-center gap-10 py-2 short:hidden sm:gap-16"
      aria-hidden>
      {picks.map((c, i) => (
        <motion.div
          key={i}
          className={
            i === 0
              ? "animate-floaty"
              : "animate-floaty [animation-delay:-1.6s]"
          }
          initial={
            reduce
              ? false
              : {
                  opacity: 0,
                  x: i === 0 ? -60 : 60,
                  rotate: i === 0 ? -20 : 20,
                }
          }
          animate={{ opacity: 1, x: 0, rotate: i === 0 ? -8 : 8 }}
          transition={{
            type: "spring",
            stiffness: 160,
            damping: 14,
            delay: 0.15,
          }}>
          {c ? <CharacterCard c={c} /> : <CardBack />}
        </motion.div>
      ))}
      <motion.span
        className="vs-text absolute text-6xl"
        initial={reduce ? false : { scale: 2 }}
        animate={{ scale: 2, rotate: -10 }}
        transition={{
          type: "spring",
          stiffness: 300,
          damping: 12,
          delay: 0.35,
        }}>
        VS
      </motion.span>
    </div>
  );
}

function Panel() {
  const { hydrated, session } = useGame();
  const invite = useInviteCode();
  const router = useRouter();
  useEffect(() => {
    if (hydrated && session && invite) router.replace(roomPath(invite));
  }, [hydrated, session, invite, router]);
  if (!hydrated)
    return (
      <div
        className="h-80 animate-pulse rounded-3xl bg-ink/5"
        aria-label="Carregando"
      />
    );
  return session ? <HomeMenu /> : <GuestStart invite={invite} />;
}

export default function Home() {
  const texts = useGame((s) => s.theme.texts);
  return (
    <main className="safe-x mx-auto grid min-h-dvh w-full max-w-6xl content-center items-center gap-6 py-6 lg:grid-cols-2 lg:gap-14 short:grid-cols-2 short:gap-6 short:py-3">
      <section className="flex flex-col items-center gap-3 text-center lg:items-start lg:text-left short:items-start short:text-left">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 220, damping: 14 }}>
          <Logo />
        </motion.div>

        <p className="max-w-md text-base font-extrabold uppercase leading-snug text-ink/90 sm:text-lg short:text-sm">
          {texts.tagline}{" "}
          <span className="text-marker">{texts.taglineHighlight}</span>
        </p>
        <CardFan />
      </section>

      <section className="mx-auto flex w-full max-w-md flex-col gap-5 short:gap-3">
        <Suspense
          fallback={
            <div className="h-80 animate-pulse rounded-3xl bg-ink/5" />
          }>
          <Panel />
        </Suspense>
      </section>
    </main>
  );
}
