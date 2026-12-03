"use client"

import { useEffect, useMemo, useState } from "react"
import type { Departure, Jalur, Segment, Vehicle } from "@/lib/data"
import { JALUR, ME, SEGMENTS, VEHICLES, jalur, seg, uid } from "@/lib/data"
import { Btn, Dialog, Field, cx, inputCls } from "@/components/ui"
import { TopBar } from "./shared"
import { getMasterData } from "@/lib/supabaseService"

interface Props {
  deps: Departure[]
  offline: boolean
  onCancel: () => void
  onSave: (d: Departure) => void | Promise<void>
  driverName?: string
  currentUser?: { nama: string; email: string; id?: string } | null
}

export default function InputKeberangkatan({
  deps,
  offline,
  onCancel,
  onSave,
  driverName,
  currentUser,
}: Props) {
  const currentDriver = driverName || currentUser?.nama || "Sopir"
  // Tanggal hari ini real-time (format YYYY-MM-DD sesuai zona waktu lokal perangkat/browser pengguna)
  const getTodayLocal = () => {
    const d = new Date()
    const year = d.getFullYear()
    const month = String(d.getMonth() + 1).padStart(2, "0")
    const day = String(d.getDate()).padStart(2, "0")
    return `${year}-${month}-${day}`
  }
  const todayReal = getTodayLocal()
  const [date, setDate] = useState(todayReal)
  const [time, setTime] = useState(() => {
    const now = new Date()
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
  })
  const [segments, setSegments] = useState<Segment[]>([])
  const [jalurList, setJalurList] = useState<Jalur[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])

  const [segmentId, setSegmentId] = useState("")
  const [jalurId, setJalurId] = useState("")
  const [veh, setVeh] = useState("")
  const [dup, setDup] = useState(false)
  const [tried, setTried] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Ambil data master terkini dari Supabase
  useEffect(() => {
    getMasterData().then((m) => {
      setSegments(m.segments || [])
      if (m.segments?.length) {
        setSegmentId((prev) => m.segments.find((s) => s.id === prev)?.id || m.segments[0].id)
      } else {
        setSegmentId("")
      }
      setJalurList(m.jalurList || [])
      setVehicles(m.vehicles || [])
      if (m.vehicles?.length) {
        setVeh((prev) => prev || m.vehicles.find((v) => v.aktif)?.plat || "")
      }
    })
  }, [])

  const jalurOpts = useMemo(() => {
    const segObj = segments.find((s) => s.id === segmentId || s.rawId === segmentId)
    const filtered = jalurList.filter((j) => {
      if (!j.aktif) return false
      return (
        j.segmentId === segmentId ||
        (j as any).segmen_id === segmentId ||
        (segObj &&
          (j.segmentId === segObj.rawId ||
            (j as any).segmen_id === segObj.rawId ||
            j.segmentId === segObj.id))
      )
    })
    return filtered.length > 0 ? filtered : jalurList.filter((j) => j.aktif)
  }, [jalurList, segmentId, segments])

  useEffect(() => {
    if (jalurOpts.length > 0 && !jalurOpts.some((j) => j.id === jalurId)) {
      setJalurId(jalurOpts[0].id)
    }
  }, [jalurOpts, jalurId])

  const matchedVeh = useMemo(() => {
    if (!veh) return undefined
    const clean = veh.trim().toLowerCase()
    return vehicles.find((v) => {
      if (!v.aktif) return false
      return (
        v.plat.toLowerCase() === clean ||
        v.cb?.toLowerCase() === clean ||
        clean.includes(v.plat.toLowerCase())
      )
    })
  }, [vehicles, veh])

  const selectedPlat = matchedVeh?.plat || veh

  const make = (): Departure => {
    const s = segments.find((x) => x.id === segmentId) || seg(segmentId)
    const j = jalurList.find((x) => x.id === jalurId) || jalur(jalurId)
    const vehId = matchedVeh?.plat || matchedVeh?.cb || selectedPlat || vehicles.find((v) => v.aktif)?.plat || "D 7021 AB"
    return {
      id: uid(),
      date,
      time,
      segmentId,
      jalurId,
      jalurNama: j?.nama,
      cb: vehId,
      driver: currentDriver,
      driverId: currentUser?.id,
      driverEmail: currentUser?.email,
      kmTempuh: j?.kmTempuh != null && Number(j.kmTempuh) > 0 ? Number(j.kmTempuh) : null,
      kmEmpty: j?.kmEmpty != null ? Number(j.kmEmpty) : 0,
      penumpang: null,
      pm: null,
      pendapatan: s?.kontrak ? (s?.nilaiTetap || null) : null,
      subsidi: s?.kontrak ? 0 : null,
      bagasi: null,
      status: "draft",
    }
  }

  const submit = async () => {
    setTried(true)
    if (!selectedPlat || !date || !time) return
    if (date < todayReal) {
      setDate(todayReal)
      return
    }
    const vehId = matchedVeh?.plat || matchedVeh?.cb || selectedPlat
    if (
      deps.some((d) => (d.cb === vehId || d.cb === selectedPlat) && d.time === time && d.jalurId === jalurId && d.date === date)
    ) {
      return setDup(true)
    }
    setSubmitting(true)
    try {
      await onSave(make())
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="md:mx-auto md:max-w-3xl md:overflow-hidden md:rounded-2xl md:border md:border-line md:bg-white md:shadow-sm">
      <TopBar title="Tambah Keberangkatan" onBack={onCancel} />
      <div className="space-y-5 px-5 py-6 md:px-6">
        <Field label="Nama sopir" locked>
          <input value={currentDriver} disabled className={inputCls()} />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4">
          <Field
            label="Tanggal"
            hint="Hari ini & seterusnya"
            error={tried && date < todayReal ? "Tanggal tidak boleh kemarin" : undefined}
          >
            <input
              type="date"
              value={date}
              min={todayReal}
              onChange={(e) => {
                const val = e.target.value
                if (val && val < todayReal) {
                  setDate(todayReal)
                } else {
                  setDate(val)
                }
              }}
              className={inputCls(tried && date < todayReal)}
            />
          </Field>
          <Field label="Jam berangkat" hint="Bebas dipilih">
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={cx(inputCls(), "num")}
            />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-4">
          <Field label="Segmen">
            <select
              value={segmentId}
              onChange={(e) => {
                const newSegId = e.target.value
                setSegmentId(newSegId)
                const firstJal = jalurList.find(
                  (j) => (j.segmentId === newSegId || (j as any).segmen_id === newSegId) && j.aktif,
                )
                if (firstJal) setJalurId(firstJal.id)
              }}
              className={cx(inputCls(), "bg-white")}
            >
              {segments
                .filter((s) => s.aktif)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Jalur">
            <select
              value={jalurId}
              onChange={(e) => setJalurId(e.target.value)}
              className={cx(inputCls(), "bg-white")}
            >
              {jalurOpts.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.nama}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field
          label="Plat Nomor Kendaraan"
          hint="Pilih plat nomor kendaraan yang beroperasi"
          error={tried && !selectedPlat ? "Pilih kendaraan dari daftar" : undefined}
        >
          <select
            value={veh}
            onChange={(e) => setVeh(e.target.value)}
            className={cx(inputCls(tried && !selectedPlat), "bg-white")}
          >
            <option value="">-- Pilih Plat Nomor Kendaraan --</option>
            {vehicles
              .filter((v) => v.aktif)
              .map((v) => (
                <option key={v.plat || v.cb} value={v.plat}>
                  {v.plat}
                </option>
              ))}
          </select>
        </Field>
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row">
          <Btn variant="outline" className="sm:flex-1" disabled={submitting} onClick={onCancel}>
            Batal
          </Btn>
          <Btn className="h-12 sm:flex-[2]" disabled={offline || submitting} onClick={submit}>
            {submitting ? "Menyimpan..." : "Lanjut ke Isi Hasil →"}
          </Btn>
        </div>
      </div>
      <Dialog
        open={dup}
        title="Data serupa sudah ada"
        onClose={() => !submitting && setDup(false)}
        actions={
          <>
            <Btn variant="outline" disabled={submitting} onClick={() => setDup(false)}>
              Periksa
            </Btn>
            <Btn
              disabled={submitting}
              onClick={async () => {
                setDup(false)
                setSubmitting(true)
                try {
                  await onSave(make())
                } finally {
                  setSubmitting(false)
                }
              }}
            >
              {submitting ? "Menyimpan..." : "Tetap simpan"}
            </Btn>
          </>
        }
      >
        Kendaraan, jam, dan jalur sama dengan data yang ada pada tanggal ini.
        Lanjutkan atau periksa kembali?
      </Dialog>
    </div>
  )
}
