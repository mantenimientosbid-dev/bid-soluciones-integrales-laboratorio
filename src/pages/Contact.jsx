import React from "react";
import { Link } from "react-router-dom";
import { Mail, MessageCircle, MapPin, Clock } from "lucide-react";

const WA_NUMBER = "524461067045";
const CONTACT_EMAIL = "mantenimientosbid@gmail.com";

export default function Contact() {
  const waLink = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(
    "Hola, me gustaría obtener más información sobre sus servicios."
  )}`;

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Hero */}
      <section className="bg-[#1E3A8A] text-white">
        <div className="max-w-4xl mx-auto px-5 py-16 md:py-24">
          <h1 className="text-3xl md:text-5xl font-extrabold font-montserrat leading-tight mb-4">
            Contacto
          </h1>
          <p className="text-lg md:text-xl text-white/85 max-w-2xl">
            ¿Tienes una duda, quieres cotizar un servicio o necesitas ayuda con una orden?
            Estamos para ayudarte.
          </p>
        </div>
      </section>

      {/* Métodos de contacto */}
      <section className="max-w-4xl mx-auto px-5 py-12 md:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* WhatsApp */}
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 hover:shadow-md transition-all flex flex-col"
          >
            <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-3" style={{ backgroundColor: "#25D366" }}>
              <MessageCircle className="w-5 h-5 text-white" />
            </div>
            <h2 className="font-bold text-[#1E3A8A] font-montserrat mb-1">WhatsApp</h2>
            <p className="text-sm text-gray-600 leading-relaxed mb-3">
              La forma más rápida de contactarnos. Respuesta en horario laboral.
            </p>
            <span className="mt-auto text-sm font-semibold" style={{ color: "#25D366" }}>
              +52 446 106 7045
            </span>
          </a>

          {/* Email */}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 hover:shadow-md transition-all flex flex-col"
          >
            <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-3" style={{ backgroundColor: "#1E3A8A" }}>
              <Mail className="w-5 h-5 text-[#F59E0B]" />
            </div>
            <h2 className="font-bold text-[#1E3A8A] font-montserrat mb-1">Correo electrónico</h2>
            <p className="text-sm text-gray-600 leading-relaxed mb-3">
              Para cotizaciones, facturas o consultas detalladas.
            </p>
            <span className="mt-auto text-sm font-semibold text-[#1E3A8A] break-all">
              {CONTACT_EMAIL}
            </span>
          </a>
        </div>

        {/* Info adicional */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <div className="flex items-center gap-3 mb-1">
              <MapPin className="w-5 h-5 text-[#F59E0B]" />
              <h2 className="font-bold text-[#1E3A8A] font-montserrat">Cobertura</h2>
            </div>
            <p className="text-sm text-gray-600 leading-relaxed">
              Servicios a domicilio en la ciudad y zona metropolitana de Querétaro.
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <div className="flex items-center gap-3 mb-1">
              <Clock className="w-5 h-5 text-[#F59E0B]" />
              <h2 className="font-bold text-[#1E3A8A] font-montserrat">Horario</h2>
            </div>
            <p className="text-sm text-gray-600 leading-relaxed">
              Lunes a sábado, 8:00 a 20:00 hrs. Atención por WhatsApp en horario laboral.
            </p>
          </div>
        </div>

        {/* CTA */}
        <div className="mt-12 bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
          <p className="text-gray-600 mb-5">¿Listo para agendar? Cotiza con precio claro en línea.</p>
          <Link
            to="/BookService"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-[#1E2A5A] bg-[#F59E0B] hover:bg-[#fbbf24] transition-all"
          >
            Agendar un servicio
          </Link>
        </div>
      </section>
    </div>
  );
}