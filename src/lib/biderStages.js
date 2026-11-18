export const STAGES = {
  solicitado:        { label: 'Agendado',    key: 'agendado',    color: '#1D4ED8', bg: '#DBEAFE', dot: '#1D4ED8' },
  confirmado:        { label: 'Agendado',    key: 'agendado',    color: '#1D4ED8', bg: '#DBEAFE', dot: '#1D4ED8' },
  tecnico_en_camino: { label: 'En camino',   key: 'en_camino',   color: '#C2410C', bg: '#FFEDD5', dot: '#F97316' },
  en_proceso:        { label: 'En servicio', key: 'en_servicio', color: '#166534', bg: '#DCFCE7', dot: '#16A34A' },
  completado:        { label: 'Completado',  key: 'completado',  color: '#15803D', bg: '#BBF7D0', dot: '#22C55E' },
  cancelado:         { label: 'Cancelado',   key: 'cancelado',   color: '#DC2626', bg: '#FEE2E2', dot: '#EF4444' },
};

export const getStage = (order) => STAGES[order?.status] || STAGES.solicitado;
export const isCobrado = (order) => order?.status === 'completado' && order?.payment_status === 'pagado';
export const isActive = (order) => ['tecnico_en_camino', 'en_proceso'].includes(order?.status);

export const SPEC_LABELS = {
  plomeria: 'Plomería', electricidad: 'Electricidad', pintura: 'Pintura',
  carpinteria: 'Carpintería', cerrajeria: 'Cerrajería', impermeabilizacion: 'Impermeabilización',
  albanileria: 'Albañilería', limpieza: 'Limpieza', jardin: 'Jardín', mantenimiento_general: 'Mantenimiento general',
};