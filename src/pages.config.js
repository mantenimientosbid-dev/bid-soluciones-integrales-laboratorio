/**
 * pages.config.js - Page routing configuration
 * 
 * This file is AUTO-GENERATED. Do not add imports or modify PAGES manually.
 * Pages are auto-registered when you create files in the ./pages/ folder.
 * 
 * THE ONLY EDITABLE VALUE: mainPage
 * This controls which page is the landing page (shown when users visit the app).
 * 
 * Example file structure:
 * 
 *   import HomePage from './pages/HomePage';
 *   import Dashboard from './pages/Dashboard';
 *   import Settings from './pages/Settings';
 *   
 *   export const PAGES = {
 *       "HomePage": HomePage,
 *       "Dashboard": Dashboard,
 *       "Settings": Settings,
 *   }
 *   
 *   export const pagesConfig = {
 *       mainPage: "HomePage",
 *       Pages: PAGES,
 *   };
 * 
 * Example with Layout (wraps all pages):
 *
 *   import Home from './pages/Home';
 *   import Settings from './pages/Settings';
 *   import __Layout from './Layout.jsx';
 *
 *   export const PAGES = {
 *       "Home": Home,
 *       "Settings": Settings,
 *   }
 *
 *   export const pagesConfig = {
 *       mainPage: "Home",
 *       Pages: PAGES,
 *       Layout: __Layout,
 *   };
 *
 * To change the main page from HomePage to Dashboard, use find_replace:
 *   Old: mainPage: "HomePage",
 *   New: mainPage: "Dashboard",
 *
 * The mainPage value must match a key in the PAGES object exactly.
 */
import Home from './pages/Home';
import ServiceCatalog from './pages/ServiceCatalog';
import ServiceDetail from './pages/ServiceDetail';
import BookService from './pages/BookService';
import MyOrders from './pages/MyOrders';
import OrderTracking from './pages/OrderTracking';
import MyProperties from './pages/MyProperties';
import Profile from './pages/Profile';
import AdminDashboard from './pages/AdminDashboard';
import AdminTechnicians from './pages/AdminTechnicians';
import AdminServices from './pages/AdminServices';
import AdminOrders from './pages/AdminOrders';
import HomeScanLanding from './pages/HomeScanLanding';
import HomeScanCapture from './pages/HomeScanCapture';
import HomeScanAnalysis from './pages/HomeScanAnalysis';
import HomeScanResults from './pages/HomeScanResults';
import Dashboard from './pages/Dashboard';
import __Layout from './Layout.jsx';


export const PAGES = {
    "Home": Home,
    "ServiceCatalog": ServiceCatalog,
    "ServiceDetail": ServiceDetail,
    "BookService": BookService,
    "MyOrders": MyOrders,
    "OrderTracking": OrderTracking,
    "MyProperties": MyProperties,
    "Profile": Profile,
    "AdminDashboard": AdminDashboard,
    "AdminTechnicians": AdminTechnicians,
    "AdminServices": AdminServices,
    "AdminOrders": AdminOrders,
    "HomeScanLanding": HomeScanLanding,
    "HomeScanCapture": HomeScanCapture,
    "HomeScanAnalysis": HomeScanAnalysis,
    "HomeScanResults": HomeScanResults,
    "Dashboard": Dashboard,
}

export const pagesConfig = {
    mainPage: "Home",
    Pages: PAGES,
    Layout: __Layout,
};