/**
 * Vercel Speed Insights initialization
 * See: https://vercel.com/docs/speed-insights/quickstart
 */
(function() {
  'use strict';
  
  // Initialize Speed Insights queue before the script loads
  window.si = window.si || function () { 
    (window.siq = window.siq || []).push(arguments); 
  };
})();
