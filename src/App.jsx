import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { pagesConfig } from './pages.config'
import { BrowserRouter as Router, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import HomeScanLanding from './pages/HomeScanLanding';
import Dashboard from './pages/Dashboard';
import Auth from './pages/Auth';
import HomeScanCapture from './pages/HomeScanCapture';
import HomeScanAnalysis from './pages/HomeScanAnalysis';
import HomeScanResults from './pages/HomeScanResults';
import BiderLanding from './pages/BiderLanding';
import BiderRegister from './pages/BiderRegister';
import BiderDashboard from './pages/BiderDashboard';
import CondoLanding from './pages/condo/CondoLanding';
import CondoInfo from './pages/CondoInfo';
import ResidentDashboard from './pages/condo/ResidentDashboard';
import CondoAdminDashboard from './pages/condo/CondoAdminDashboard';
import CondoReportFlow from './pages/condo/CondoReportFlow';
import HomeScanValueMessage from './pages/HomeScanValueMessage';
import CondoWalkthrough from './pages/condo/CondoWalkthrough';
import BookService from './pages/BookService';
import AdminNotifications from './pages/AdminNotifications';
import AdminCRMExport from './pages/AdminCRMExport';
import AdminTechMap from './pages/AdminTechMap';
import AdminHomeScan from './pages/AdminHomeScan';
import AdminDashboard from './pages/AdminDashboard';
import AdminOrders from './pages/AdminOrders';
import AdminTechnicians from './pages/AdminTechnicians';
import AdminServices from './pages/AdminServices';
import AdminFinanzas from './pages/AdminFinanzas';
import AdminAnalytics from './pages/AdminAnalytics';
import AdminConfiguracion from './pages/AdminConfiguracion';
import AdminPipeline from './pages/AdminPipeline';
import AdminTiempos from './pages/AdminTiempos';
import AdminSolicitudesBider from './pages/AdminSolicitudesBider';
import AdminInicio from './pages/AdminInicio';
import AdminBibliotecaConstructiva from './pages/AdminBibliotecaConstructiva';
import AdminTrabajosAsignar from './pages/AdminTrabajosAsignar';
import ArquitectoDashboard from './pages/ArquitectoDashboard';
import ArquitectoProjectDetail from './pages/ArquitectoProjectDetail';
import ArquitectoFinanzas from './pages/ArquitectoFinanzas';

import OpsCalendar from './pages/OpsCalendar';
import OpsProjectDetail from './pages/OpsProjectDetail';
import OpsResources from './pages/OpsResources';
import OpsMaterials from './pages/OpsMaterials';
import OpsReports from './pages/OpsReports';
import OpsAudit from './pages/OpsAudit';
import OpsCriticalPath from './pages/OpsCriticalPath';
import InteligenciaMateriales from './pages/InteligenciaMateriales';
import AprendizajeBidai from './pages/AprendizajeBidai';
import MembresiaVitrina from './pages/MembresiaVitrina';
import MiMembresia from './pages/MiMembresia';
import AdminMembresias from './pages/AdminMembresias';
import AdminFichas from './pages/AdminFichas';
import BidOS from './pages/BidOS';
import BidOSClients from './pages/BidOSClients';
import BidOSBiders from './pages/BidOSBiders';
import BidOSCities from './pages/BidOSCities';
import BidOSSuppliers from './pages/BidOSSuppliers';
import BidOSMaterials from './pages/BidOSMaterials';
import BidOSCompras from './pages/BidOSCompras';
import BidOSInventario from './pages/BidOSInventario';
import PlanningBoard from './pages/PlanningBoard';
import TechWorkProof from './pages/TechWorkProof';
import Cotizacion from './pages/Cotizacion';
import MisCotizaciones from './pages/MisCotizaciones';
import MisPagos from './pages/MisPagos';
import Documento from './pages/Documento';
import SolicitudExtra from './pages/SolicitudExtra';
import ConfirmacionServicio from './pages/ConfirmacionServicio';
import MensajePostServicio from './pages/MensajePostServicio';
import Ficha from './pages/Ficha';
import CronogramaFirma from './pages/CronogramaFirma';
import CotizacionProveedores from './pages/CotizacionProveedores';
import HomeScanConfirm from './pages/HomeScanConfirm';
import About from './pages/About';
import Contact from './pages/Contact';
import VisualStudio from './pages/VisualStudio';
import VisualStudioSession from './pages/VisualStudioSession';
import VisualStudioDiagnostico from './pages/VisualStudioDiagnostico';
// WorkProofCapture is an alias route for TechWorkProof
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import FloatingWhatsApp from './components/FloatingWhatsApp';
import ScrollToTop from './components/ScrollToTop';
import FloatingChatBot from './components/FloatingChatBot';
import DemoBanner from './components/DemoBanner';
import DemoParamPreserver from './components/DemoParamPreserver';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ObraRouteGuard from './components/ObraRouteGuard';
import SeoMetaManager from './components/SeoMetaManager';
import PublicErrorBoundary from './components/PublicErrorBoundary';
import { PreviewProvider } from '@/lib/previewMode';
import PreviewBanner from './components/preview/PreviewBanner';

// Rutas PÚBLICAS: accesibles sin sesión iniciada. Son los links que se mandan
// por WhatsApp/correo a clientes que aún no tienen cuenta (cotización, ficha,
// confirmación, documento, cronograma, solicitud extra, mensaje post-servicio)
// más las páginas de marketing y onboarding. Si la app exige auth global,
// estas rutas igual renderizan — el bloqueo de auth solo aplica a rutas protegidas.
const PUBLIC_PATHS = new Set([
  '/',
  '/cotizacion',
  '/Cotizacion',
  '/confirmacion-servicio',
  '/documento',
  '/cronograma',
  '/ficha',
  '/solicitud-extra',
  '/mensaje-post-servicio',
  '/condo',
  '/condo/landing',
  '/condo/report',
  '/condo/walkthrough',
  '/membresia',
  '/bider',
  '/bider/register',
  '/auth',
  '/HomeScanLanding',
  '/HomeScanCapture',
  '/HomeScanAnalysis',
  '/HomeScanResults',
  '/HomeScanValueMessage',
  '/BookService',
  '/about',
  '/contact',
]);

const isPublicPath = (pathname) => {
  if (PUBLIC_PATHS.has(pathname)) return true;
  // /condo/dashboard/* requiere sesión (residente/admin) — no es pública
  if (pathname.startsWith('/condo/') && !pathname.startsWith('/condo/dashboard')) return true;
  return false;
};

const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];
const MainPage = mainPageKey ? Pages[mainPageKey] : <></>;

const LayoutWrapper = ({ children, currentPageName }) => Layout ?
  <Layout currentPageName={currentPageName}>{children}</Layout>
  : <>{children}</>;

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();
  const location = useLocation();
  const pathIsPublic = isPublicPath(location.pathname);

  // GATE DE AUTH SOLO PARA RUTAS PROTEGIDAS. Las rutas públicas (cotización,
  // ficha, documento, confirmación, cronograma, solicitud-extra, mensaje-post-
  // servicio, marketing, onboarding) se mandan a clientes SIN cuenta: renderizan
  // de inmediato, sin esperar al chequeo de sesión y sin que un authError las
  // bloquee o redirija a login. Short-circuit total — nunca pueden quedar en
  // blanco. La propia página decide si requiere auth para acciones puntuales
  // (ej. firmar una cotización exige cuenta).
  if (!pathIsPublic) {
    if (isLoadingPublicSettings || isLoadingAuth) {
      return (
        <div className="fixed inset-0 flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
        </div>
      );
    }
    if (authError) {
      if (authError.type === 'user_not_registered') return <UserNotRegisteredError />;
      if (authError.type === 'auth_required') { navigateToLogin(); return null; }
    }
  }

  // Render the main app — envuelto en ErrorBoundary para que un error de
  // runtime nunca deje la pantalla en blanco (muestra mensaje + contacto).
  return (
    <PublicErrorBoundary>
    <Routes>
      <Route path="/" element={
        <LayoutWrapper currentPageName={mainPageKey}>
          <MainPage />
        </LayoutWrapper>
      } />
      {Object.entries(Pages)
        .filter(([path]) => !path.startsWith("Admin"))
        .map(([path, Page]) => (
        <Route
          key={path}
          path={`/${path}`}
          element={
            <LayoutWrapper currentPageName={path}>
              <Page />
            </LayoutWrapper>
          }
        />
      ))}
      {/* Redirects from old capitalized admin routes to canonical /admin/* routes */}
      <Route path="/AdminDashboard" element={<Navigate to="/admin/inicio" replace />} />
      <Route path="/AdminOrders" element={<Navigate to="/admin/pedidos" replace />} />
      <Route path="/AdminTechnicians" element={<Navigate to="/admin/tecnicos" replace />} />
      <Route path="/AdminServices" element={<Navigate to="/admin/servicios" replace />} />
      <Route path="/HomeScanLanding" element={<HomeScanLanding />} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/Dashboard" element={<LayoutWrapper currentPageName="Dashboard"><Dashboard /></LayoutWrapper>} />
      <Route path="/HomeScanCapture" element={<HomeScanCapture />} />
      <Route path="/HomeScanAnalysis" element={<HomeScanAnalysis />} />
      <Route path="/HomeScanResults" element={<HomeScanResults />} />
      <Route path="/BookService" element={<LayoutWrapper currentPageName="BookService"><BookService /></LayoutWrapper>} />
      <Route path="/bider" element={<LayoutWrapper currentPageName="BiderLanding"><BiderLanding /></LayoutWrapper>} />
      <Route path="/bider/register" element={<BiderRegister />} />
      <Route path="/bider/dashboard" element={<BiderDashboard />} />
      <Route path="/condo" element={<CondoInfo />} />
      <Route path="/condo/landing" element={<CondoLanding />} />
      <Route path="/condo/dashboard/user" element={<ResidentDashboard />} />
      <Route path="/condo/dashboard/admin" element={<CondoAdminDashboard />} />
      <Route path="/condo/report" element={<CondoReportFlow />} />
      <Route path="/condo/walkthrough" element={<CondoWalkthrough />} />
      <Route path="/HomeScanValueMessage" element={<HomeScanValueMessage />} />
      <Route path="/admin/notifications" element={<AdminNotifications />} />
      <Route path="/admin/crm" element={<Navigate to="/bidos/clientes" replace />} />
      <Route path="/admin/techmap" element={<AdminTechMap />} />
      <Route path="/AdminHomeScan" element={<AdminHomeScan />} />
      <Route path="/AdminFinanzas" element={<AdminFinanzas />} />
      <Route path="/AdminAnalytics" element={<Navigate to="/admin/inicio" replace />} />
      {/* /admin/* canonical routes */}
      <Route path="/admin/inicio" element={<AdminInicio />} />
      <Route path="/admin/biblioteca-constructiva" element={<AdminBibliotecaConstructiva />} />
      <Route path="/admin/dashboard" element={<Navigate to="/admin/inicio" replace />} />
      <Route path="/admin/pedidos" element={<Navigate to="/admin/pipeline" replace />} />
      <Route path="/admin/tecnicos" element={<AdminTechnicians />} />
      <Route path="/admin/servicios" element={<AdminServices />} />
      <Route path="/admin/homescan-v2" element={<AdminHomeScan />} />
      <Route path="/admin/finanzas" element={<AdminFinanzas />} />
      <Route path="/admin/analytics" element={<Navigate to="/admin/inicio" replace />} />
      <Route path="/admin/configuracion" element={<AdminConfiguracion />} />
      <Route path="/admin/pipeline" element={<AdminPipeline />} />
      <Route path="/admin/tiempos" element={<AdminTiempos />} />
      <Route path="/admin/solicitudes-bider" element={<AdminSolicitudesBider />} />
      <Route path="/OpsCalendar" element={<ObraRouteGuard><OpsCalendar /></ObraRouteGuard>} />
      <Route path="/admin/trabajos-por-asignar" element={<ObraRouteGuard><AdminTrabajosAsignar /></ObraRouteGuard>} />
      <Route path="/arquitecto" element={<ObraRouteGuard><ArquitectoDashboard /></ObraRouteGuard>} />
      <Route path="/arquitecto/proyecto" element={<ObraRouteGuard><ArquitectoProjectDetail /></ObraRouteGuard>} />
      <Route path="/arquitecto/finanzas" element={<ObraRouteGuard><ArquitectoFinanzas /></ObraRouteGuard>} />
      <Route path="/OpsProjectDetail" element={<OpsProjectDetail />} />
      <Route path="/cotizacion-proveedores" element={<ObraRouteGuard><CotizacionProveedores /></ObraRouteGuard>} />
      <Route path="/HomeScanConfirm" element={<HomeScanConfirm />} />
      <Route path="/OpsResources" element={<OpsResources />} />
      <Route path="/OpsMaterials" element={<OpsMaterials />} />
      <Route path="/OpsReports" element={<Navigate to="/admin/inicio" replace />} />
      <Route path="/OpsAudit" element={<OpsAudit />} />
      <Route path="/OpsCriticalPath" element={<OpsCriticalPath />} />
      <Route path="/materiales/inteligencia" element={<ObraRouteGuard><InteligenciaMateriales /></ObraRouteGuard>} />
      <Route path="/aprendizaje-bidai" element={<ObraRouteGuard><AprendizajeBidai /></ObraRouteGuard>} />
      <Route path="/membresia" element={<LayoutWrapper currentPageName="MembresiaVitrina"><MembresiaVitrina /></LayoutWrapper>} />
      <Route path="/mi-membresia" element={<LayoutWrapper currentPageName="MiMembresia"><MiMembresia /></LayoutWrapper>} />
      <Route path="/admin/membresias" element={<AdminMembresias />} />
      <Route path="/admin/fichas" element={<AdminFichas />} />
      <Route path="/bidos" element={<BidOS />} />
      <Route path="/bidos/clientes" element={<BidOSClients />} />
      <Route path="/bidos/biders" element={<Navigate to="/admin/tecnicos" replace />} />
      <Route path="/bidos/ciudades" element={<BidOSCities />} />
      <Route path="/bidos/proveedores" element={<BidOSSuppliers />} />
      <Route path="/bidos/materiales" element={<BidOSMaterials />} />
      <Route path="/bidos/compras" element={<BidOSCompras />} />
      <Route path="/bidos/inventario" element={<BidOSInventario />} />
      <Route path="/admin/planning" element={<PlanningBoard />} />
      <Route path="/bider/work-proof" element={<TechWorkProof />} />
      <Route path="/WorkProofCapture" element={<TechWorkProof />} />
      <Route path="/cotizacion" element={<Cotizacion />} />
      <Route path="/mis-cotizaciones" element={<LayoutWrapper currentPageName="MisCotizaciones"><MisCotizaciones /></LayoutWrapper>} />
      <Route path="/mis-pagos" element={<LayoutWrapper currentPageName="MisPagos"><MisPagos /></LayoutWrapper>} />
      <Route path="/documento" element={<Documento />} />
      <Route path="/solicitud-extra" element={<SolicitudExtra />} />
      <Route path="/confirmacion-servicio" element={<ConfirmacionServicio />} />
      <Route path="/mensaje-post-servicio" element={<MensajePostServicio />} />
      <Route path="/ficha" element={<Ficha />} />
      <Route path="/about" element={<LayoutWrapper currentPageName="About"><About /></LayoutWrapper>} />
      <Route path="/contact" element={<LayoutWrapper currentPageName="Contact"><Contact /></LayoutWrapper>} />
      <Route path="/cronograma" element={<CronogramaFirma />} />
      <Route path="/visual-studio" element={<LayoutWrapper currentPageName="VisualStudio"><VisualStudio /></LayoutWrapper>} />
      <Route path="/visual-studio/sesion" element={<LayoutWrapper currentPageName="VisualStudioSession"><VisualStudioSession /></LayoutWrapper>} />
      <Route path="/visual-studio/diagnostico" element={<LayoutWrapper currentPageName="VisualStudioDiagnostico"><VisualStudioDiagnostico /></LayoutWrapper>} />
      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </PublicErrorBoundary>
  );
};


function SiteSupportWidgets() {
  const { pathname } = useLocation();
  if (pathname.replace(/\/$/, "") === "/visual-studio/sesion") return null;
  return <><FloatingWhatsApp /><FloatingChatBot /></>;
}

function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <SeoMetaManager />
          <DemoParamPreserver />
          <PreviewProvider>
            <AuthenticatedApp />
            <PreviewBanner />
          </PreviewProvider>
          <SiteSupportWidgets />
        </Router>
        <Toaster />
        <DemoBanner />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
