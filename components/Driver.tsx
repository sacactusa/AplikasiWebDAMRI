"use client"

import { useMemo, useRef, useState, useEffect } from "react"
import { supabase } from "@/lib/supabase"
import { History, List, Plus, User } from "lucide-react"
import type { Departure } from "@/lib/data"
import { ME } from "@/lib/data"
import { Logo, cx } from "@/components/ui"
import DaftarKeberangkatan from "./driver/DaftarKeberangkatan"
import RiwayatSopir from "./driver/RiwayatSopir"
import ProfilSopir from "./driver/ProfilSopir"
import InputKeberangkatan from "./driver/InputKeberangkatan"
import DetailKeberangkatan from "./driver/DetailKeberangkatan"
import { DRIVER_PHOTO, type DriverProfile } from "./driver/shared"
import { createDeparture, updateDeparture, deleteDraftDeparture, getDepartures } from "@/lib/supabaseService"

interface Props {
  deps: Departure[]
  setDeps: React.Dispatch<React.SetStateAction<Departure[]>>
  offline: boolean
  toast: (t: string, type?: "success" | "error") => void
  onLogout: () => void
  submitted: (d: Departure) => void
  currentUser?: { nama: string; email: string; id?: string; foto?: string; telepon?: string } | null
}

type View =
  | { n: "list" }
  | { n: "riwayat" }
  | { n: "profil" }
  | { n: "add" }
  | { n: "detail"; id: string; dep?: Departure }

export default function Driver({
  deps,
  setDeps,
  offline,
  toast,
  onLogout,
  submitted,
  currentUser,
}: Props) {
  const [view, setView] = useState<View>({ n: "list" })
  const lastTabRef = useRef<"list" | "riwayat">("list")
  const [profile, setProfile] = useState<DriverProfile>(() => {
    if (typeof window !== "undefined") {
      try {
        const key = currentUser?.email ? "damri_driver_profile_" + currentUser.email : "damri_driver_profile"
        const saved = localStorage.getItem(key)
        if (saved) {
          const parsed = JSON.parse(saved)
          if (parsed.foto && parsed.foto.includes("images.unsplash.com")) {
            parsed.foto = DRIVER_PHOTO
          }
          return parsed
        }
      } catch { }
    }
    return {
      nama: currentUser?.nama || "Sopir",
      email: currentUser?.email || "",
      telepon: currentUser?.telepon || "",
      foto: currentUser?.foto || DRIVER_PHOTO,
    }
  })

  useEffect(() => {
    if (currentUser) {
      setProfile((prev) => ({
        ...prev,
        nama: currentUser.nama || prev.nama,
        email: currentUser.email || prev.email,
        foto: currentUser.foto || prev.foto || DRIVER_PHOTO,
        telepon: currentUser.telepon || prev.telepon,
      }))

      // Ambil data profil terbaru dari Supabase (termasuk foto_url & telepon) lintas browser
      if (currentUser.id) {
        supabase
          .from("profiles")
          .select("nama, telepon, foto_url")
          .eq("id", currentUser.id)
          .single()
          .then(({ data, error }) => {
            if (data && !error) {
              const foto = data.foto_url || DRIVER_PHOTO
              const telepon = data.telepon || ""
              const nama = data.nama || currentUser.nama
              setProfile((p) => {
                const next = { ...p, nama, telepon, foto }
                try {
                  const key = "damri_driver_profile_" + currentUser.email
                  localStorage.setItem(key, JSON.stringify(next))
                } catch { }
                return next
              })
            }
          })
      }
    }
  }, [currentUser])
  const [password, setPassword] = useState("damri123")
  const mine = useMemo(
    () =>
      deps
        .filter((d) => {
          return (
            (currentUser?.id && d.driverId === currentUser.id) ||
            (currentUser?.email && d.driverEmail?.toLowerCase() === currentUser.email.toLowerCase()) ||
            d.driver === profile.nama ||
            (currentUser?.nama && d.driver.toLowerCase() === currentUser.nama.toLowerCase())
          )
        })
        .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)),
    [deps, profile.nama, currentUser],
  )
  const pendingRevisions = useMemo(
    () => mine.filter((d) => d.status === "perbaikan" || Boolean(d.rejectNote)).length,
    [mine],
  )
  const tab =
    view.n === "profil"
      ? "profil"
      : view.n === "riwayat"
        ? "riwayat"
        : view.n === "detail"
          ? lastTabRef.current
          : "list"
  const showNav =
    view.n === "list" || view.n === "riwayat" || view.n === "profil"
  const online = !offline

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" })
  }, [view.n])

  const navItems = [
    {
      k: "list" as const,
      l: "Keberangkatan",
      badge: pendingRevisions,
      icon: (size: number) => <List size={size} />,
      v: { n: "list" } as View,
    },
    {
      k: "riwayat" as const,
      l: "Riwayat",
      badge: 0,
      icon: (size: number) => <History size={size} />,
      v: { n: "riwayat" } as View,
    },
    {
      k: "profil" as const,
      l: "Profil",
      badge: 0,
      icon: (size: number) => <User size={size} />,
      v: { n: "profil" } as View,
    },
  ]

  const handleDeleteDraft = async (id: string) => {
    const target = deps.find((d) => d.id === id)
    if (!target || target.status !== "draft") {
      toast("Hanya draft yang dapat dihapus")
      return
    }

    setDeps((prev) => prev.filter((d) => d.id !== id))
    toast("Draft keberangkatan berhasil dihapus")

    await deleteDraftDeparture(id, profile.nama)

    if (view.n === "detail" && view.id === id) {
      setView({ n: lastTabRef.current })
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-white md:flex-row md:bg-wash">
      {/* Sidebar Desktop (lg+) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-navy-900/20 bg-gradient-to-b from-navy to-navy-900 p-4 text-white shadow-sm lg:flex">
        <div className="mb-6 mt-1 px-2">
          <Logo light />
        </div>
        <nav className="space-y-1">
          {navItems.map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setView(t.v)}
              className={cx(
                "flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold transition cursor-pointer",
                tab === t.k
                  ? "bg-white text-navy shadow-sm"
                  : "text-white/80 hover:bg-white/10 hover:text-white",
              )}
            >
              <span className="flex items-center gap-3">
                {t.icon(18)}
                {t.l}
              </span>
              {t.badge > 0 && (
                <span
                  className={cx(
                    "num rounded-full px-2 py-0.5 text-xs font-bold",
                    tab === t.k
                      ? "bg-red-600 text-white"
                      : "bg-red-500/80 text-white",
                  )}
                >
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="mt-auto border-t border-white/15 pt-4">
          <button
            type="button"
            onClick={() => setView({ n: "profil" })}
            className={cx(
              "group flex w-full items-center gap-3 rounded-xl p-2 text-left transition cursor-pointer",
              tab === "profil"
                ? "bg-white text-navy shadow-sm"
                : "hover:bg-white/10",
            )}
          >
            <span className="relative shrink-0">
              <img
                src={profile.foto || DRIVER_PHOTO}
                alt=""
                className="size-10 rounded-full object-cover"
              />
              <span
                className={cx(
                  "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2",
                  tab === "profil" ? "border-white" : "border-navy",
                  online ? "bg-emerald-400" : "bg-slate-400",
                )}
              />
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={cx(
                  "truncate text-sm font-semibold",
                  tab === "profil" ? "text-navy" : "text-white",
                )}
              >
                {profile.nama}
              </p>
              <p
                className={cx(
                  "text-xs",
                  tab === "profil" ? "text-navy/70" : "text-white/60",
                )}
              >
                Sopir DAMRI
              </p>
            </div>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navbar Tablet (md - lg) */}
        <header className="sticky top-0 z-30 hidden h-16 items-center justify-between gap-4 border-b border-line bg-white/95 px-6 shadow-2xs backdrop-blur-md md:flex lg:hidden">
          <Logo />
          <nav className="flex items-center gap-1.5">
            {navItems.map((t) => (
              <button
                key={t.k}
                type="button"
                onClick={() => setView(t.v)}
                className={cx(
                  "relative flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition cursor-pointer",
                  tab === t.k
                    ? "bg-navy text-white shadow-xs"
                    : "text-mute hover:bg-wash hover:text-ink",
                )}
              >
                {t.icon(17)}
                <span>{t.l}</span>
                {t.badge > 0 && (
                  <span
                    className={cx(
                      "num rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none",
                      tab === t.k
                        ? "bg-red-500 text-white"
                        : "bg-red-100 text-red-700",
                    )}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setView({ n: "profil" })}
            title={profile.nama}
            className="flex items-center gap-2.5 rounded-full border border-line bg-wash/70 py-1 pl-1 pr-3 transition hover:bg-wash cursor-pointer"
          >
            <span className="relative shrink-0">
              <img
                src={profile.foto || DRIVER_PHOTO}
                alt=""
                className="size-8 rounded-full object-cover"
              />
              <span
                className={cx(
                  "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white",
                  online ? "bg-emerald-400" : "bg-slate-400",
                )}
              />
            </span>
            <span className="max-w-[110px] truncate text-xs font-semibold text-ink">
              {profile.nama}
            </span>
          </button>
        </header>

        <main className="w-full flex-1 pb-24 md:mx-auto md:max-w-5xl md:px-6 md:py-6 lg:px-8 lg:py-8">
        {view.n === "list" && (
          <DaftarKeberangkatan
            mine={mine}
            nama={profile.nama}
            foto={profile.foto}
            onOpen={(id) => {
              lastTabRef.current = "list"
              setView({ n: "detail", id })
            }}
            onAdd={() => setView({ n: "add" })}
            onDeleteDraft={handleDeleteDraft}
          />
        )}
        {view.n === "riwayat" && (
          <RiwayatSopir
            mine={mine}
            nama={profile.nama}
            foto={profile.foto}
            onOpen={(id) => {
              lastTabRef.current = "riwayat"
              setView({ n: "detail", id })
            }}
          />
        )}
        {view.n === "profil" && (
          <ProfilSopir
            profile={profile}
            setProfile={async (p) => {
              setProfile(p)
              if (typeof window !== "undefined") {
                try {
                  const key = currentUser?.email ? "damri_driver_profile_" + currentUser.email : "damri_driver_profile"
                  localStorage.setItem(key, JSON.stringify(p))
                  if (currentUser?.id) {
                    const dbFoto = p.foto && p.foto !== DRIVER_PHOTO ? p.foto : null
                    await supabase
                      .from("profiles")
                      .update({
                        nama: p.nama,
                        telepon: p.telepon,
                        foto_url: dbFoto,
                        updated_at: new Date().toISOString(),
                      })
                      .eq("id", currentUser.id)
                  }
                } catch (err) {
                  console.error("Gagal simpan profil sopir ke Supabase:", err)
                }
              }
            }}
            password={password}
            setPassword={setPassword}
            offline={offline}
            toast={toast}
            onLogout={onLogout}
            count={mine.length}
          />
        )}
        {view.n === "add" && (
          <InputKeberangkatan
            deps={deps}
            offline={offline}
            driverName={profile.nama}
            currentUser={currentUser}
            onCancel={() => setView({ n: lastTabRef.current })}
            onSave={async (d) => {
              const res = await createDeparture(d, currentUser?.email)
              if (res.success && res.id) {
                const saved = { ...d, id: res.id }
                setDeps((p) => [saved, ...p.filter((x) => x.id !== d.id && x.id !== res.id)])
                setView({ n: "detail", id: res.id, dep: saved })
                toast("Jadwal tersimpan. Silakan isi hasil operasional lalu klik Kirim.")
              } else {
                toast("Gagal menyimpan ke database Supabase", "error")
              }
            }}
          />
        )}
        {view.n === "detail" && (() => {
          const targetDep = deps.find((d) => d.id === view.id) || view.dep
          if (!targetDep) {
            return (
              <div className="flex min-h-[50vh] flex-col items-center justify-center p-8 text-center">
                <p className="text-sm text-mute">Memuat detail keberangkatan...</p>
                <button
                  onClick={() => setView({ n: lastTabRef.current })}
                  className="mt-4 text-xs font-semibold text-navy underline cursor-pointer"
                >
                  Kembali ke daftar
                </button>
              </div>
            )
          }
          return (
            <DetailKeberangkatan
              key={view.id}
              dep={targetDep}
              offline={offline}
              currentUser={currentUser}
              onBack={() => setView({ n: lastTabRef.current })}
              onDeleteDraft={handleDeleteDraft}
              onSave={async (d) => {
                await updateDeparture(d, profile.nama)
                getDepartures().then((live) => setDeps(live)).catch(() => { })
                setDeps((p) => p.map((x) => (x.id === d.id ? d : x)))
                setView({ n: lastTabRef.current })
                toast("Draft berhasil disimpan")
              }}
              onSubmit={async (d) => {
                const ok = await updateDeparture(d, profile.nama)
                if (!ok) {
                  toast("Gagal mengirim keberangkatan ke koordinator", "error")
                  return
                }
                getDepartures().then((live) => setDeps(live)).catch(() => { })
                const sentDep = { ...d, status: "dikirim" as const, rejectNote: undefined }
                setDeps((p) => [sentDep, ...p.filter((x) => x.id !== d.id)])
                submitted(sentDep)
                setView({ n: lastTabRef.current })
                toast(targetDep?.rejectNote ? "Perbaikan berhasil dikirim ke koordinator!" : "Keberangkatan berhasil dikirim ke koordinator!", "success")
              }}
            />
          )
        })()}
        </main>
      </div>

      {view.n === "list" && (
        <button
          type="button"
          onClick={() => setView({ n: "add" })}
          className="fixed bottom-24 right-4 z-30 flex h-14 items-center gap-2 rounded-full bg-navy pl-4 pr-5 text-sm font-semibold text-white shadow-lg transition hover:bg-navy-700 cursor-pointer md:bottom-8 md:right-8"
        >
          <Plus size={20} /> Tambah
        </button>
      )}

      {showNav && (
        <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-3 border-t border-line bg-white pb-2 shadow-lg md:hidden">
          {navItems.map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setView(t.v)}
              className={cx(
                "flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold",
                tab === t.k ? "text-navy" : "text-mute",
              )}
            >
              <span className="relative inline-flex items-center justify-center">
                {t.icon(22)}
                {t.badge > 0 && (
                  <span className="absolute -right-2 -top-1 grid size-4 place-items-center rounded-full bg-red-600 text-[10px] font-bold text-white shadow-xs">
                    {t.badge}
                  </span>
                )}
              </span>
              {t.l}
              <span
                className={cx(
                  "h-0.5 w-8 rounded",
                  tab === t.k ? "bg-navy" : "bg-transparent",
                )}
              />
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
