import { useEffect, useState, type FormEvent } from 'react';
import { Settings, Save } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Button, Card, Input, Label, PageHeader, Select, Spinner } from '../../components/ui';
import { useToast } from '../../components/Toaster';

export default function AdminSettings() {
  const { data, loading } = useApi<Record<string, string>>('/users/admin/settings');
  const [f, setF] = useState({ platformName: '', registrationOpen: 'true', labSessionMinutes: '60' });
  const { toast } = useToast();
  useEffect(() => {
    if (data) setF((x) => ({ ...x, ...data }));
  }, [data]);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api('/users/admin/settings', { method: 'PUT', body: f });
      toast('Sozlamalar saqlandi');
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  if (loading) return <Spinner />;
  return (
    <div className="max-w-2xl">
      <PageHeader icon={<Settings className="size-5" />} title="Sozlamalar" subtitle="Platforma sozlamalari. O'zgarishlar audit jurnaliga yoziladi." />
      <Card>
        <form onSubmit={save} className="space-y-5">
          <div><Label>Platforma nomi</Label><Input value={f.platformName} onChange={(e) => setF({ ...f, platformName: e.target.value })} maxLength={60} /></div>
          <div>
            <Label hint="yopiq bo'lsa, akkauntlarni faqat admin yaratadi">Talabalarning o'zi ro'yxatdan o'tishi</Label>
            <Select value={f.registrationOpen} onChange={(e) => setF({ ...f, registrationOpen: e.target.value })}><option value="true">Ochiq</option><option value="false">Yopiq</option></Select>
          </div>
          <div><Label hint="yangi sessiyalarga qo'llanadi">Lab sessiyasi davomiyligi (daqiqa)</Label><Input type="number" min={10} max={240} value={f.labSessionMinutes} onChange={(e) => setF({ ...f, labSessionMinutes: e.target.value })} /></div>
          <Button type="submit"><Save className="size-4" /> Saqlash</Button>
        </form>
      </Card>
    </div>
  );
}
