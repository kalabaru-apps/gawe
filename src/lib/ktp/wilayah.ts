import { wilayahIndonesia } from '@/data/wilayah-indonesia'

export interface KabKota {
  code: string
  name: string
}

export interface Province {
  provinceCode: string
  provinceName: string
  kabkota: KabKota[]
}

// Uppercase names, as printed on KTP cards. Source and date: src/data/wilayah-indonesia.ts.
export const WILAYAH: Province[] = wilayahIndonesia.values.map((p) => ({
  ...p,
  provinceName: p.provinceName.toUpperCase(),
  kabkota: p.kabkota.map((k) => ({ ...k, name: k.name.toUpperCase() })),
}))

export function randomProvince(): Province {
  return WILAYAH[Math.floor(Math.random() * WILAYAH.length)]
}

export function randomKabKota(province: Province): KabKota {
  return province.kabkota[Math.floor(Math.random() * province.kabkota.length)]
}

export function getProvinceByCode(code: string): Province | undefined {
  return WILAYAH.find((p) => p.provinceCode === code)
}
