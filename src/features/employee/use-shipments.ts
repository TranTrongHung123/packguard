import { useEffect, useState } from 'react'
import { backend, type Shipment } from '../../lib/supabase'

/** The camera and both shipment pages use the same shop-scoped list. */
export function useShipments(shopId: string) {
  const [rows, setRows] = useState<Shipment[] | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      const result: Shipment[] = []
      for (let from = 0; ; from += 500) {
        const { data, error } = await backend().from('shipments').select('*')
          .eq('shop_id', shopId).order('created_at', { ascending: false }).order('id').range(from, from + 499)
        if (error) throw error
        if (cancelled) return
        result.push(...data)
        if (data.length < 500) break
      }
      if (!cancelled) setRows(result)
    }
    void load().catch(() => {
      if (!cancelled) setError('Không tải được danh sách mã vận đơn. Kiểm tra kết nối mạng và thử lại.')
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [shopId, revision])

  return { rows, error, loading, reload: () => setRevision((n) => n + 1) }
}
