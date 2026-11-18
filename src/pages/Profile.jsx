import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import {
  User, Mail, Phone, MapPin, CreditCard, Bell,
  ChevronRight, LogOut, Shield, Gift, Star
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle
} from "@/components/ui/dialog";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

export default function Profile() {
  const [user, setUser] = useState(null);
  const [showEdit, setShowEdit] = useState(false);
  const [phone, setPhone] = useState("");

  useEffect(() => {
    base44.auth.me().then(u => {
      setUser(u);
      setPhone(u.phone || "");
    }).catch(() => {});
  }, []);

  const handleSave = async () => {
    await base44.auth.updateMe({ phone });
    const u = await base44.auth.me();
    setUser(u);
    setShowEdit(false);
  };

  // Generate referral code from email
  const referralCode = user?.email ? "BID-" + user.email.split("@")[0].toUpperCase().slice(0, 6) : "";

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-[#0A1628] mb-8">Mi perfil</h1>

      {/* User Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-br from-[#0A1628] to-[#162544] rounded-3xl p-6 mb-6"
      >
        <div className="flex items-center gap-4 mb-4">
          <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center">
            <User className="w-8 h-8 text-white/80" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">{user?.full_name || "Usuario"}</h2>
            <p className="text-white/50 text-sm">{user?.email}</p>
          </div>
        </div>
        <Button
          variant="outline"
          onClick={() => setShowEdit(true)}
          className="border-white/20 text-white hover:bg-white/10 rounded-xl bg-transparent"
        >
          Editar perfil
        </Button>
      </motion.div>

      {/* Referral Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-100 rounded-2xl p-5 mb-6"
      >
        <div className="flex items-center gap-3 mb-2">
          <Gift className="w-5 h-5 text-amber-600" />
          <h3 className="font-bold text-[#0A1628]">Invita y gana</h3>
        </div>
        <p className="text-sm text-gray-600 mb-3">
          Comparte tu código y ambos reciben $100 en créditos
        </p>
        <div className="bg-white/80 rounded-xl px-4 py-3 flex items-center justify-between">
          <span className="font-mono font-bold text-[#0A1628]">{referralCode}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigator.clipboard?.writeText(referralCode)}
            className="text-amber-600 hover:text-amber-700"
          >
            Copiar
          </Button>
        </div>
      </motion.div>

      {/* Menu Items */}
      <div className="space-y-2">
        {[
          { icon: CreditCard, label: "Métodos de pago", desc: "Administra tus tarjetas" },
          { icon: Bell, label: "Notificaciones", desc: "Configura alertas" },
          { icon: Shield, label: "Seguridad", desc: "Contraseña y privacidad" },
          { icon: Star, label: "Mis calificaciones", desc: "Historial de reseñas" },
        ].map((item, i) => (
          <motion.button
            key={i}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + i * 0.04 }}
            className="w-full flex items-center gap-4 bg-white rounded-xl border border-gray-100 p-4 hover:bg-gray-50 transition-all text-left"
          >
            <div className="w-10 h-10 bg-gray-50 rounded-xl flex items-center justify-center">
              <item.icon className="w-5 h-5 text-gray-500" />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-sm text-[#0A1628]">{item.label}</h3>
              <p className="text-xs text-gray-500">{item.desc}</p>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-300" />
          </motion.button>
        ))}

        <motion.button
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          onClick={() => base44.auth.logout("/")}
          className="w-full flex items-center gap-4 bg-white rounded-xl border border-red-50 p-4 hover:bg-red-50 transition-all text-left mt-4"
        >
          <div className="w-10 h-10 bg-red-50 rounded-xl flex items-center justify-center">
            <LogOut className="w-5 h-5 text-red-500" />
          </div>
          <span className="font-semibold text-sm text-red-600">Cerrar sesión</span>
        </motion.button>
      </div>

      {/* Edit Dialog */}
      <Dialog open={showEdit} onOpenChange={setShowEdit}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar perfil</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <Label>Nombre</Label>
              <Input value={user?.full_name || ""} disabled className="mt-1 rounded-xl bg-gray-50" />
            </div>
            <div>
              <Label>Email</Label>
              <Input value={user?.email || ""} disabled className="mt-1 rounded-xl bg-gray-50" />
            </div>
            <div>
              <Label>Teléfono</Label>
              <Input
                placeholder="+52 55 1234 5678"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                className="mt-1 rounded-xl"
              />
            </div>
            <Button onClick={handleSave} className="w-full h-12 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl font-semibold">
              Guardar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}