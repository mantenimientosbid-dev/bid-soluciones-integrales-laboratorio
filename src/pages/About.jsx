import React from "react";
import { Link } from "react-router-dom";
import { Wrench, ShieldCheck, Camera, MapPin, Heart } from "lucide-react";

export default function About() {
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Hero */}
      <section className="bg-[#1E3A8A] text-white">
        <div className="max-w-4xl mx-auto px-5 py-16 md:py-24">
          <h1 className="text-3xl md:text-5xl font-extrabold font-montserrat leading-tight mb-4">
            Acerca de BID Soluciones Integrales
          </h1>
          <p className="text-lg md:text-xl text-white/85 max-w-2xl">
            Mantenimiento del hogar y la empresa en Querétaro, con técnicos verificados,
            precios transparentes y evidencia fotográfica de cada servicio.
          </p>
        </div>
      </section>

      {/* Cuerpo */}
      <section className="max-w-4xl mx-auto px-5 py-12 md:py-16">
        <div className="prose prose-lg max-w-none">
          <p className="text-gray-700 leading-relaxed text-lg">
            BID Soluciones Integrales es la plataforma de mantenimiento del hogar y la empresa
            en Querétaro. Conectamos a hogares, condominios y negocios con técnicos verificados
            en plomería, electricidad, pintura, carpintería, impermeabilización y mantenimiento
            general, mostrando el precio antes de agendar y dejando evidencia fotográfica de
            cada trabajo terminado.
          </p>

          <h2 className="text-2xl font-bold text-[#1E3A8A] font-montserrat mt-10 mb-3">
            Nuestra misión
          </h2>
          <p className="text-gray-700 leading-relaxed text-lg">
            Que cualquier persona pueda resolver un problema en su propiedad con la misma
            confianza con la que pide un servicio digital. Por eso mostramos el precio desde
            el principio, asignamos técnicos verificados y dejamos constancia fotográfica de
            cada servicio, para que sepas exactamente qué pagas y qué recibes.
          </p>

          <h2 className="text-2xl font-bold text-[#1E3A8A] font-montserrat mt-10 mb-3">
            ¿Para quién es BID?
          </h2>
          <p className="text-gray-700 leading-relaxed text-lg">
            Para familias que necesitan arreglar algo hoy, para administradores de condominio
            que buscan un solo proveedor confiable para todas las áreas comunes, para anfitriones
            de Airbnb que cuidan sus propiedades a distancia y para negocios que requieren
            mantenimiento recurrente sin contratos largos. También para técnicos que buscan
            trabajo formal, pago por jornada y una app para gestionar su día.
          </p>

          <h2 className="text-2xl font-bold text-[#1E3A8A] font-montserrat mt-10 mb-3">
            ¿Quién construye BID?
          </h2>
          <p className="text-gray-700 leading-relaxed text-lg">
            BID es construido y operado por un equipo local en Querétaro, con técnicos propios
            verificados y una plataforma propia de asignación, seguimiento en vivo y control de
            calidad. Diseñamos cada flujo —desde la cotización hasta la firma del cierre— para
            que el cliente y el técnico tengan una experiencia clara, rápida y transparente.
          </p>
        </div>

        {/* Tarjetas de valores */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-12">
          {[
            { icon: ShieldCheck, title: "Técnicos verificados", text: "Cada técnico pasa un proceso de validación antes de recibir trabajos." },
            { icon: Camera, title: "Evidencia fotográfica", text: "Fotos antes y después de cada servicio, firmadas por el cliente." },
            { icon: MapPin, title: "Cobertura en Querétaro", text: "Servicios a domicilio en la ciudad y zona metropolitana de Querétaro." },
          ].map((c) => (
            <div key={c.title} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-3" style={{ backgroundColor: "#1E3A8A" }}>
                <c.icon className="w-5 h-5 text-[#F59E0B]" />
              </div>
              <h3 className="font-bold text-[#1E3A8A] font-montserrat mb-1">{c.title}</h3>
              <p className="text-sm text-gray-600 leading-relaxed">{c.text}</p>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="mt-12 bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
          <Wrench className="w-8 h-8 text-[#F59E0B] mx-auto mb-3" />
          <h2 className="text-xl font-bold text-[#1E3A8A] font-montserrat mb-2">
            ¿Necesitas un servicio?
          </h2>
          <p className="text-gray-600 mb-5">Cotiza en línea con precio claro y agenda en minutos.</p>
          <Link
            to="/BookService"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-[#1E2A5A] bg-[#F59E0B] hover:bg-[#fbbf24] transition-all"
          >
            <Heart className="w-4 h-4" />
            Agendar un servicio
          </Link>
        </div>
      </section>
    </div>
  );
}