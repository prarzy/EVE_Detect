import React, { useState, useRef, useEffect, useMemo, useCallback, memo } from "react";
import {
  Upload,
  ChevronRight,
  ChevronLeft,
  Activity,
  AlertCircle,
  CheckCircle,
  Info,
  MessageSquare,
  Send,
  Loader2,
  LogOut,
  User,
  History,
  Calendar,
  Clock,
  Trash2,
  Plus,
} from "lucide-react";

// Central API base for all backend requests
const API_BASE = (import.meta.env && import.meta.env.VITE_API_BASE) || "http://127.0.0.1:8000";

// Fallback helper: tries API_BASE then localhost
const API_FALLBACK_BASE = "http://localhost:8000";
const apiFetch = async (path, options) => {
  const bases = [API_BASE, API_FALLBACK_BASE].filter((v, i, arr) => arr.indexOf(v) === i);
  let lastError = null;
  for (const base of bases) {
    try {
      return await fetch(`${base}${path}`, options);
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError || new Error("Network request failed");
};

// Clean up oversized localStorage on app start
try {
  const checkAndCleanStorage = () => {
    let totalSize = 0;
    for (let key in localStorage) {
      if (localStorage.hasOwnProperty(key)) {
        totalSize += localStorage.getItem(key).length;
      }
    }
    // If localStorage is > 3MB, clear conversations
    if (totalSize > 3000000) {
      localStorage.removeItem('riskConversations');
      localStorage.removeItem('activeConversationId');
    }
  };
  checkAndCleanStorage();
} catch (e) {
  // Silently fail
}

const App = () => {
  const [activePage, setActivePage] = useState(() => {
    return localStorage.getItem('activePage') || "home";
  });
  const [authToken, setAuthToken] = useState(() => {
    return localStorage.getItem('authToken') || null;
  });
  const [currentUser, setCurrentUser] = useState(() => {
    const user = localStorage.getItem('currentUser');
    return user ? JSON.parse(user) : null;
  });
  const [trialUsage, setTrialUsage] = useState(() => {
    const usage = localStorage.getItem('trialUsage');
    return usage ? JSON.parse(usage) : {
      risk: null,
      breast: null,
      cervical: null,
      lung: null
    };
  });

  // Refs for home page sections + smooth scroll helper
  const servicesRef = useRef(null);
  const aboutRef = useRef(null);
  const scrollToSection = (ref) => {
    if (ref && ref.current) {
      ref.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Persist activePage to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem('activePage', activePage);
  }, [activePage]);

  // Persist authToken to localStorage whenever it changes
  useEffect(() => {
    if (authToken) {
      localStorage.setItem('authToken', authToken);
    } else {
      localStorage.removeItem('authToken');
    }
  }, [authToken]);

  // Persist currentUser to localStorage whenever it changes
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('currentUser', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('currentUser');
    }
  }, [currentUser]);

  // Supported cancer types listing for navigation and cards
  const cancerTypes = useMemo(() => [
    { id: "breast", name: "Breast", icon: "🎗️" },
    { id: "cervical", name: "Cervical", icon: "🔬" },
    { id: "lung", name: "Lung", icon: "🩺" },
  ], []);

  // Trial access helpers for unauthenticated users
  const checkTrialAccess = useCallback((t) => {
    const usageValue = trialUsage?.[t];
    if (!usageValue) return true;
    const last = Date.parse(usageValue);
    if (Number.isNaN(last)) return true;
    return (Date.now() - last) > 24 * 60 * 60 * 1000;
  }, [trialUsage]);

  const useTrialAccess = useCallback((t) => {
    const nowIso = new Date().toISOString();
    const next = { ...trialUsage, [t]: nowIso };
    setTrialUsage(next);
    try {
      localStorage.setItem("trialUsage", JSON.stringify(next));
    } catch {}
  }, [trialUsage]);

  // Logout helper
  const logout = useCallback(() => {
    setAuthToken(null);
    setCurrentUser(null);
    try {
      localStorage.removeItem("authToken");
      localStorage.removeItem("currentUser");
    } catch {}
    setActivePage("home");
  }, []);

  // Risk chat messages state - lifted to App level to persist across remounts
  const [riskMessages, setRiskMessages] = useState([
    { 
      role: "ai", 
      content: "Hello! I'm EVE, your Risk Assessment Assistant. I can analyze your lifestyle factors, genetic history and recent cancer screening results to identify potential risk correlations. How can I help you today?" 
    }
  ]);

  // Update welcome message when auth status changes
  useEffect(() => {
    if (activePage === "risk" && riskMessages.length === 1) {
      // Only update if there's just the welcome message
      setRiskMessages([{
        role: "ai",
        content: authToken && currentUser 
          ? "Welcome back! I'm EVE, your Risk Assessment Assistant. I can analyze your lifestyle factors, genetic history and recent cancer screening results to identify potential risk correlations. How can I help you today?"
          : "Hello! I'm EVE, your Risk Assessment Assistant. I can analyze your lifestyle factors, genetic history and recent cancer screening results to identify potential risk correlations. How can I help you today?"
      }]);
    }
  }, [authToken, currentUser, activePage]);

    // Risk Calculator Page component (simplified to resolve JSX errors)
    const RiskCalculatorPage = () => {
      const [recentPredictions, setRecentPredictions] = useState([]);
      const [loadingHistory, setLoadingHistory] = useState(false);
      const [userInput, setUserInput] = useState("");
      const [isSending, setIsSending] = useState(false);
      const [sidebarVisible, setSidebarVisible] = useState(true);
      const chatEndRef = useRef(null);

      // Fetch prediction history on mount
      useEffect(() => {
        let isMounted = true;
        
        const fetchPredictions = async () => {
          if (!authToken) {
            setRecentPredictions([]);
            return;
          }
          
          try {
            setLoadingHistory(true);
            const predResponse = await apiFetch(`/history/predictions`, {
              headers: {
                "Authorization": `Bearer ${authToken}`
              }
            });
            
            if (isMounted && predResponse.ok) {
              const data = await predResponse.json();
              setRecentPredictions(data.predictions || []);
            } else if (isMounted) {
              setRecentPredictions([]);
            }
          } catch (error) {
            console.error("Error fetching predictions:", error);
            if (isMounted) {
              setRecentPredictions([]);
            }
          } finally {
            if (isMounted) {
              setLoadingHistory(false);
            }
          }
        };

        fetchPredictions();
        
        return () => {
          isMounted = false;
        };
      }, [authToken]);

      const startNewChat = () => {
        const welcomeMessage = authToken && currentUser 
          ? "Welcome back! I'm EVE, your Risk Assessment Assistant. I can analyze your lifestyle factors, genetic history and recent cancer screening results to identify potential risk correlations. How can I help you today?"
          : "Hello! I'm EVE, your Risk Assessment Assistant. I can analyze your lifestyle factors, genetic history and recent cancer screening results to identify potential risk correlations. How can I help you today?";
        
        setRiskMessages([{
          role: "ai",
          content: welcomeMessage
        }]);
        setUserInput("");
      };

      const attachPredictionToChat = (pred) => {
        const predictionSummary = `I'd like to discuss my ${pred.cancer_type} cancer screening from ${new Date(pred.created_at).toLocaleDateString()}. The result was ${pred.prediction} with ${Number(pred.confidence).toFixed(1)}% confidence.`;
        
        setRiskMessages([...riskMessages, { 
          role: "user", 
          content: predictionSummary 
        }]);
        
        // Automatically send to AI
        handleSendMessageWithContent(predictionSummary);
      };

      const handleSendMessageWithContent = async (messageContent) => {
        setIsSending(true);

        try {
          const headers = { "Content-Type": "application/json" };
          if (authToken) {
            headers["Authorization"] = `Bearer ${authToken}`;
          }

          const response = await apiFetch("/chat", {
            method: "POST",
            headers,
            body: JSON.stringify({
              message: messageContent,
              history: riskMessages
            })
          });

          if (!response.ok) {
            throw new Error("Failed to get response");
          }

          const data = await response.json();
          setRiskMessages([...riskMessages, 
            { role: "user", content: messageContent },
            { role: "ai", content: data.response }
          ]);
          setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        } catch (error) {
          console.error("Chat error:", error);
          setRiskMessages([...riskMessages, 
            { role: "user", content: messageContent },
            { 
              role: "ai", 
              content: "I apologize, but I'm having trouble connecting right now. Please try again." 
            }
          ]);
          setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        } finally {
          setIsSending(false);
        }
      };

      const handleSendMessage = async () => {
        if (!userInput.trim() || isSending) return;

        const userMessage = userInput.trim();
        setUserInput("");
        
        // Add user message to chat
        const newMessages = [...riskMessages, { role: "user", content: userMessage }];
        setRiskMessages(newMessages);
        setIsSending(true);

        try {
          const headers = { "Content-Type": "application/json" };
          if (authToken) {
            headers["Authorization"] = `Bearer ${authToken}`;
          }

          const response = await apiFetch("/chat", {
            method: "POST",
            headers,
            body: JSON.stringify({
              message: userMessage,
              history: riskMessages
            })
          });

          if (!response.ok) {
            throw new Error("Failed to get response");
          }

          const data = await response.json();
          setRiskMessages([...newMessages, { role: "ai", content: data.response }]);
          setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        } catch (error) {
          console.error("Chat error:", error);
          setRiskMessages([...newMessages, { 
            role: "ai", 
            content: "I apologize, but I'm having trouble connecting right now. Please try again." 
          }]);
          setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        } finally {
          setIsSending(false);
        }
      };

      const handleKeyPress = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          handleSendMessage();
        }
      };

      return (
        <div className="flex-1 bg-pink-50 p-6">
          <div className="w-full max-w-6xl mx-auto">
            <button
              onClick={() => setActivePage("home")}
              className="flex items-center text-pink-500 hover:text-pink-600 mb-6 font-semibold cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" /> Back to Home
            </button>

            <div className="flex gap-6">
              {/* Left Sidebar - Prediction History Only */}
              {sidebarVisible && (
                <div className="w-80 flex-shrink-0">
                  {/* Prediction History */}
                  <div className="bg-white rounded-3xl shadow-xl overflow-hidden h-[650px] flex flex-col">
                    <div className="p-4 border-b border-gray-100 flex items-center gap-3">
                      <div className="bg-pink-100 p-2 rounded-lg">
                        <History className="w-4 h-4 text-pink-600" />
                      </div>
                      <div className="flex-1">
                        <h3 className="font-bold text-gray-800 text-sm leading-tight">Prediction History</h3>
                        <p className="text-xs text-gray-500">Discuss your results with EVE</p>
                      </div>
                    </div>
                    <div className="flex-1 overflow-y-auto">
                      {authToken ? (
                        loadingHistory ? (
                          <div className="flex items-center justify-center p-6">
                            <Loader2 className="w-6 h-6 animate-spin text-pink-500" />
                          </div>
                        ) : recentPredictions.length > 0 ? (
                          <div className="p-3 space-y-2">
                            {recentPredictions.map((pred) => (
                              <div key={pred.id} className="bg-gray-50 rounded-lg p-3 hover:bg-pink-50 transition-colors border-2 border-transparent hover:border-pink-200 group cursor-pointer">
                                <div className="flex items-start gap-2 mb-2">
                                  <span className="text-xs font-semibold px-2 py-0.5 bg-pink-100 text-pink-700 rounded uppercase">
                                    {pred.cancer_type}
                                  </span>
                                  <button
                                    onClick={() => attachPredictionToChat(pred)}
                                    className="ml-auto bg-pink-500 text-white px-2 py-1 rounded text-xs font-semibold hover:bg-pink-600 transition-colors flex items-center gap-1"
                                    title="Discuss with EVE"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    Discuss
                                  </button>
                                </div>
                                <div className="text-sm font-medium text-gray-800 mb-1">{pred.prediction}</div>
                                <div className="text-xs text-gray-600 mb-1">
                                  Confidence: {Number(pred.confidence).toFixed(1)}%
                                </div>
                                <div className="text-xs text-gray-400">
                                  {new Date(pred.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                </div>
                              </div>
                            ))}
                            <button 
                              onClick={() => setActivePage("profile")} 
                              className="w-full mt-2 py-2 text-xs text-pink-600 hover:text-pink-700 font-semibold"
                            >
                              View All History →
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center justify-center p-6 text-center h-full">
                            <Activity className="w-12 h-12 text-gray-300 mb-3" />
                            <p className="text-gray-600 text-sm font-medium mb-1">No screening results yet</p>
                            <p className="text-gray-500 text-xs">Get a cancer screening to discuss results with EVE</p>
                          </div>
                        )
                      ) : (
                        <div className="flex flex-col items-center justify-center p-6 text-center h-full">
                          <Activity className="w-12 h-12 text-gray-300 mb-3" />
                          <p className="text-gray-600 text-sm font-medium mb-1">Login to view predictions</p>
                          <p className="text-gray-500 text-xs">Access your screening history and discuss with EVE</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Main Chat Area */}
              <div className="flex-1">
                <div className="bg-white rounded-3xl shadow-xl overflow-hidden flex flex-col h-[650px] w-full">
                  <div className="bg-pink-500 p-6 text-white flex items-center gap-4">
                    <button 
                      onClick={() => setSidebarVisible(prev => !prev)}
                      className="bg-white/20 p-2 rounded-lg hover:bg-white/30 transition-colors cursor-pointer"
                      title={sidebarVisible ? "Hide sidebar" : "Show sidebar"}
                    >
                      {sidebarVisible ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                    </button>
                    <div className="bg-white/20 p-2 rounded-lg">
                      <MessageSquare className="w-6 h-6" />
                    </div>
                    <div className="flex-1">
                      <h2 className="font-bold text-xl leading-none">EVE Risk AI</h2>
                      <p className="text-pink-100 text-xs mt-1 font-medium">Lifestyle & Genetic Analysis Bot</p>
                    </div>
                    <button 
                      onClick={startNewChat}
                      className="bg-white/20 px-4 py-2 rounded-lg hover:bg-white/30 transition-colors cursor-pointer flex items-center gap-2 font-semibold text-sm"
                      title="Start a new conversation"
                    >
                      <Plus className="w-4 h-4" />
                      New Chat
                    </button>
                  </div>

                  <div className="flex-1 p-6 bg-white overflow-y-auto">
                    <div className="space-y-4">
                      {riskMessages.map((msg, idx) => (
                        <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[80%] p-4 rounded-2xl ${
                            msg.role === 'user' 
                              ? 'bg-pink-500 text-white' 
                              : 'bg-gray-100 text-gray-800'
                          }`}>
                            <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                          </div>
                        </div>
                      ))}
                      {isSending && (
                        <div className="flex justify-start">
                          <div className="bg-gray-100 text-gray-800 p-4 rounded-2xl">
                            <Loader2 className="w-5 h-5 animate-spin text-pink-500" />
                          </div>
                        </div>
                      )}
                      <div ref={chatEndRef} />
                    </div>
                  </div>

                  <div className="p-4 border-t border-gray-100 flex gap-2 bg-gray-50">
                    <input
                      type="text"
                      value={userInput}
                      onChange={(e) => setUserInput(e.target.value)}
                      onKeyPress={handleKeyPress}
                      disabled={isSending}
                      placeholder="Describe your health history or habits..."
                      className="flex-1 p-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-pink-500 text-sm bg-white disabled:bg-gray-50"
                    />
                    <button 
                      onClick={handleSendMessage}
                      disabled={isSending || !userInput.trim()}
                      className="bg-pink-500 text-white p-3 rounded-xl hover:bg-pink-600 transition-shadow cursor-pointer disabled:bg-pink-300 disabled:cursor-not-allowed"
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    };

    

  const HomePage = () => (
    <>
      <div className="flex-1 bg-gradient-to-br from-pink-50 via-white to-pink-50">
      <div className="container mx-auto px-6 py-16">
        <div className="flex flex-col lg:flex-row items-center gap-12">
          <div className="flex-1 space-y-6">
            <div className="inline-block px-4 py-2 bg-pink-100 text-pink-600 rounded-full text-sm font-semibold">
              AI-Powered Detection
            </div>
            <h1 className="text-5xl lg:text-6xl font-bold text-gray-800">
              We provide <span className="text-pink-500">advanced cancer detection</span> services you can trust!
            </h1>
            <p className="text-lg text-gray-600 leading-relaxed">
              EVE-Detect leverages cutting-edge artificial intelligence to assist medical professionals in early cancer detection. Our platform provides accurate, explainable analysis for breast, cervical, and lung cancer screening.
            </p>
            <div className="flex gap-4 pt-4">
              <button onClick={() => setActivePage(authToken ? "breast" : "login")} className="px-8 py-3 bg-pink-500 text-white rounded-lg font-semibold hover:bg-pink-600 transition-colors shadow-lg cursor-pointer">
                Get Started
              </button>
              <button onClick={() => scrollToSection(aboutRef)} className="px-8 py-3 border-2 border-pink-500 text-pink-500 rounded-lg font-semibold hover:bg-pink-50 transition-colors cursor-pointer">
                Learn More
              </button>
            </div>
          </div>
          <div className="flex-1">
            <div className="relative">
              <div className="absolute inset-0 bg-pink-200 rounded-full blur-3xl opacity-30"></div>
              <img src="https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=600&h=600&fit=crop" alt="Medical professionals" className="relative rounded-2xl shadow-2xl" />
            </div>
          </div>
        </div>
      </div>

      <div ref={servicesRef} className="bg-white py-20">
        <div className="container mx-auto px-6 text-center">
          <div className="text-center mb-12">
            <p className="text-pink-500 font-semibold mb-2">OUR SERVICES</p>
            <h2 className="text-4xl font-bold text-gray-800">
              We are always ready to help you & your patients
            </h2>
            <p className="text-gray-600 mt-4 max-w-2xl mx-auto">
              Our AI-powered platform provides comprehensive cancer detection
              services with explainable insights for medical professionals.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {cancerTypes.map((cancer) => (
              <div key={cancer.id} onClick={() => setActivePage(cancer.id)} className="bg-gradient-to-br from-pink-50 to-white p-8 rounded-2xl shadow-lg hover:shadow-xl transition-all cursor-pointer border-2 border-transparent hover:border-pink-200">
                <div className="w-16 h-16 bg-pink-100 rounded-xl flex items-center justify-center mb-4 text-3xl">{cancer.icon}</div>
                <h3 className="text-2xl font-bold text-gray-800 mb-3">{cancer.name}</h3>
                <p className="text-gray-600 mb-4">Advanced AI analysis with detailed explanations to support clinical decision-making.</p>
                <div className="flex items-center text-pink-500 font-semibold">Start Analysis <ChevronRight className="ml-2 w-5 h-5" /></div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div ref={aboutRef} className="bg-pink-50 py-24">
        <div className="container mx-auto px-6">
          <div className="flex flex-col lg:flex-row items-center gap-16">
            <div className="flex-1">
               <img src="https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=600&h=400&fit=crop" className="rounded-2xl shadow-xl" alt="AI Technology"/>
            </div>
            <div className="flex-1 space-y-6">
              <div className="flex items-center gap-2 text-pink-500 font-bold uppercase tracking-wider"><Info className="w-5 h-5" /> About EVE-Detect</div>
              <h2 className="text-4xl font-bold text-gray-800">Empowering Women Through Tech</h2>
              <p className="text-gray-600 text-lg leading-relaxed">
                EVE-Detect is an advanced medical imaging platform dedicated to empowering women through early cancer detection. Our AI models are trained on diverse datasets to ensure high accuracy. With "Explainable AI", we ensure healthcare providers understand exactly how predictions are made.
              </p>
            </div>
          </div>
        </div>
      </div>
      </div>
    </>
  );

  const CancerDetectionPage = ({ type }) => {
    const cancer = cancerTypes.find((c) => c.id === type);
    
    const [localUploadedImage, setLocalUploadedImage] = useState(null);
    const [selectedFile, setSelectedFile] = useState(null); 
    const [localAnalysisResult, setLocalAnalysisResult] = useState(null);
    const [isPredicting, setIsPredicting] = useState(false);
    const [showResult, setShowResult] = useState(false);
    const [hasUsedTrial, setHasUsedTrial] = useState(false);

    const handleLocalImageUpload = (e) => {
      const file = e.target.files[0];
      if (file) {
        setSelectedFile(file); 
        const reader = new FileReader();
        reader.onloadend = () => {
          setLocalUploadedImage(reader.result);
          setLocalAnalysisResult(null);
          setShowResult(false);
        };
        reader.readAsDataURL(file);
      }
    };

    const handlePredict = async () => {
      // Check trial access for non-authenticated users
      if (!authToken && !checkTrialAccess(type)) {
        alert(`Your free trial for ${cancer.name} Cancer Detection has been used. Try again in 24 hours or login for unlimited access.`);
        setActivePage("login");
        return;
      }

      if (!selectedFile) return;

      setIsPredicting(true);
      
      // Mark trial as used AFTER starting prediction for non-authenticated users
      if (!authToken && checkTrialAccess(type)) {
        useTrialAccess(type);
        setHasUsedTrial(true);
      }

      const formData = new FormData();
      formData.append("file", selectedFile);

      try {
        const headers = {};
        if (authToken) {
          headers["Authorization"] = `Bearer ${authToken}`;
        }

        const response = await apiFetch(`/predict/${type}`, {
          method: "POST",
          headers: headers,
          body: formData,
        });

        if (!response.ok) {
          if (response.status === 401) {
            alert("Session expired. Please login again.");
            logout();
            return;
          }
          try {
            const errJson = await response.json();
            const detail = errJson?.detail || JSON.stringify(errJson);
            alert(`Analysis failed (${response.status}): ${detail}`);
          } catch (_) {
            const errText = await response.text();
            alert(`Analysis failed (${response.status}): ${errText}`);
          }
          return;
        }

        const data = await response.json();
        
        // Check for validation warnings
        if (data.validation && data.validation.warnings && data.validation.warnings.length > 0) {
          const warningMessage = data.validation.warnings.join('\\n');
          
          if (!data.validation.is_likely_valid) {
            const shouldContinue = window.confirm(
              `⚠️ Image Validation Warning:\\n\\n${warningMessage}\\n\\n${data.validation.recommendation}\\n\\nDo you want to see the results anyway?`
            );
            if (!shouldContinue) {
              setIsPredicting(false);
              return;
            }
          }
        }
        
        setLocalAnalysisResult({
          confidence: data.confidence,
          prediction: data.prediction,
          explanation: data.explanation,
          confidence_band: data.confidence_band,
          confidence_note: data.confidence_note,
          validation: data.validation || null,
        });
        setShowResult(true);
      } catch (error) {
        console.error("Error:", error);
        alert(`Connection error: ${error.message}`);
      } finally {
        setIsPredicting(false);
      }
    };

    return (
      <div className="flex-1 bg-gradient-to-br from-pink-50 via-white to-pink-50 p-8">
        <div className="max-w-4xl mx-auto">
          <button onClick={() => setActivePage("home")} className="flex items-center text-pink-500 hover:text-pink-600 mb-6 font-semibold cursor-pointer">
            <ChevronLeft className="w-5 h-5" /> Back to Home
          </button>
          
          <div className="text-center mb-8">
            <div className="text-6xl mb-4">{cancer.icon}</div>
            <h1 className="text-4xl font-bold text-gray-800 mb-3">{cancer.name} Cancer Detection</h1>
            <div className="mt-4 max-w-2xl mx-auto bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-lg">
              <div className="flex items-start">
                <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 mr-3 flex-shrink-0" />
                <div className="text-left">
                  <p className="text-sm font-semibold text-amber-800 mb-1">
                    ⚠️ Important: {type === 'cervical' ? 'Pap Smear Images Only' : 'Histopathology Images Only'}
                  </p>
                  <p className="text-xs text-amber-700">
                    {type === 'cervical' 
                      ? 'This model is trained on Pap smear cytology images. Please upload only Pap smear images for accurate analysis.'
                      : 'This model is trained on histopathology images. Please upload only histopathology/biopsy tissue images for accurate analysis.'
                    } Uploading other types of images may produce unreliable results.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-xl p-8 mb-8">
            <div className="border-3 border-dashed border-pink-300 rounded-xl p-12 text-center hover:border-pink-400 transition-colors">
              <input type="file" accept="image/*" onChange={handleLocalImageUpload} className="hidden" id={`file-upload-${type}`} />
              <label htmlFor={`file-upload-${type}`} className="cursor-pointer">
                <Upload className="w-16 h-16 text-pink-400 mx-auto mb-4" />
                <p className="text-xl font-semibold text-gray-700 mb-2">Click to upload medical image</p>
              </label>
            </div>
          </div>

          {localUploadedImage && (
            <div className="bg-white rounded-2xl shadow-xl p-8 grid md:grid-cols-2 gap-8">
              <div className="flex flex-col">
                <h3 className="text-xl font-bold text-gray-800 mb-4">Uploaded Image</h3>
                <img src={localUploadedImage} alt="Uploaded" className="rounded-lg w-full shadow-lg mb-6" />
                {!showResult && (
                  <button 
                    onClick={handlePredict}
                    disabled={isPredicting}
                    className="w-full py-4 bg-pink-500 text-white rounded-xl font-bold text-lg shadow-lg hover:bg-pink-600 transition-all flex items-center justify-center gap-2 disabled:bg-pink-300"
                  >
                    {isPredicting ? <><Loader2 className="w-5 h-5 animate-spin" /> Analyzing...</> : <><Activity className="w-5 h-5" /> Run AI Prediction</>}
                  </button>
                )}
              </div>
              <div className="space-y-6">
                <h3 className="text-xl font-bold text-gray-800 mb-4">Analysis Results</h3>
                {showResult && localAnalysisResult ? (
                  <div className="space-y-6">
                    {/* Validation Warnings */}
                    {localAnalysisResult.validation && localAnalysisResult.validation.warnings && localAnalysisResult.validation.warnings.length > 0 && (
                      <div className={`p-4 rounded-lg border-l-4 ${
                        localAnalysisResult.validation.is_likely_valid 
                          ? 'bg-yellow-50 border-yellow-500' 
                          : 'bg-red-50 border-red-500'
                      }`}>
                        <div className="flex items-start">
                          <AlertCircle className={`w-5 h-5 mt-0.5 mr-3 flex-shrink-0 ${
                            localAnalysisResult.validation.is_likely_valid ? 'text-yellow-600' : 'text-red-600'
                          }`} />
                          <div>
                            <p className={`font-semibold mb-1 ${
                              localAnalysisResult.validation.is_likely_valid ? 'text-yellow-800' : 'text-red-800'
                            }`}>
                              {localAnalysisResult.validation.is_likely_valid ? '⚠️ Quality Warning' : '❌ Validation Failed'}
                            </p>
                            <ul className={`text-xs list-disc list-inside space-y-1 ${
                              localAnalysisResult.validation.is_likely_valid ? 'text-yellow-700' : 'text-red-700'
                            }`}>
                              {localAnalysisResult.validation.warnings.map((warning, idx) => (
                                <li key={idx}>{warning}</li>
                              ))}
                            </ul>
                            <p className={`text-xs mt-2 italic ${
                              localAnalysisResult.validation.is_likely_valid ? 'text-yellow-600' : 'text-red-600'
                            }`}>
                              {localAnalysisResult.validation.recommendation}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                    
                    <div className="p-4 bg-pink-50 rounded-lg flex justify-between">
                      <span className="font-semibold text-gray-700">Prediction:</span>
                      <span className="text-pink-600 font-bold">{localAnalysisResult.prediction}</span>
                    </div>
                    <div className="p-4 bg-pink-50 rounded-lg">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-gray-700">Confidence:</span>
                        <div className="flex items-center gap-2">
                          <span className="text-pink-600 font-bold">{Number(localAnalysisResult.confidence).toFixed(1)}%</span>
                          {localAnalysisResult.confidence_band && (
                            <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
                              localAnalysisResult.confidence_band === 'high'
                                ? 'bg-green-100 text-green-700'
                                : localAnalysisResult.confidence_band === 'moderate'
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-amber-100 text-amber-700'
                            }`}>
                              {localAnalysisResult.confidence_band === 'high' ? 'High' : localAnalysisResult.confidence_band === 'moderate' ? 'Moderate' : 'Low'}
                            </span>
                          )}
                        </div>
                      </div>
                      {localAnalysisResult.confidence_note && (
                        <p className="text-xs text-gray-600 mt-2">{localAnalysisResult.confidence_note}</p>
                      )}
                    </div>
                    <div className="bg-pink-50 p-4 rounded-lg border border-pink-100">
                      <div className="flex items-start justify-between mb-2">
                        <h4 className="font-bold text-gray-800 underline italic">Rationale</h4>
                        {/* Validation Confidence Band */}
                        {localAnalysisResult.validation?.confidence_flag && (
                          <span className={`px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wide ${
                            localAnalysisResult.validation.confidence_flag === 'suspicious'
                              ? 'bg-red-100 text-red-800 border-2 border-red-400'
                              : localAnalysisResult.validation.confidence_flag === 'high'
                                ? 'bg-green-100 text-green-800 border-2 border-green-400'
                                : localAnalysisResult.validation.confidence_flag === 'medium'
                                  ? 'bg-blue-100 text-blue-800 border-2 border-blue-400'
                                  : localAnalysisResult.validation.confidence_flag === 'low'
                                    ? 'bg-yellow-100 text-yellow-800 border-2 border-yellow-400'
                                    : 'bg-orange-100 text-orange-800 border-2 border-orange-400'
                          }`}>
                            {localAnalysisResult.validation.confidence_flag === 'suspicious' ? '⚠️ Suspicious' :
                             localAnalysisResult.validation.confidence_flag === 'high' ? '✓ High' :
                             localAnalysisResult.validation.confidence_flag === 'medium' ? '○ Medium' :
                             localAnalysisResult.validation.confidence_flag === 'low' ? '◐ Low' :
                             '◯ Very Low'}
                          </span>
                        )}
                      </div>
                      <p className="text-gray-600 text-sm leading-relaxed">{localAnalysisResult.explanation}</p>
                      {/* Explanation of badges */}
                      <div className="mt-3 pt-3 border-t border-pink-200">
                        <p className="text-xs text-gray-500 italic">
                          <Info className="w-3 h-3 inline mr-1" />
                          The badge above shows <span className="font-semibold">prediction certainty</span>, while the quality badge checks <span className="font-semibold">image validity</span> (correct image type + confidence pattern).
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full min-h-[200px] flex flex-col items-center justify-center border-2 border-dashed border-gray-100 rounded-xl p-8 text-center">
                    <Info className="w-12 h-12 text-gray-300 mb-2" />
                    <p className="text-gray-400 text-sm">Awaiting Analysis...</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
  );
};

  const LoginPage = () => {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    const handleLogin = async (e) => {
      e.preventDefault();
      setIsLoading(true);

      try {
        const formData = new FormData();
        formData.append('username', email);
        formData.append('password', password);

        const response = await apiFetch(`/login`, {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.detail || "Login failed");
        }

        const data = await response.json();
        setAuthToken(data.access_token);
        setCurrentUser(data.user);
        setActivePage("home");
      } catch (error) {
        alert(error.message);
      } finally {
        setIsLoading(false);
      }
    };

    return (
      <div className="flex-1 bg-gradient-to-br from-pink-50 via-white to-pink-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
          <div className="text-center mb-8">
            <img src="/logo.png" alt="EVE-Detect Logo" className="w-20 h-20 mx-auto mb-4 object-contain" />
            <h2 className="text-3xl font-bold text-gray-800">Welcome Back</h2>
            <p className="text-gray-600 mt-2">Login to access your health dashboard</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Email or Username</label>
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500"
                placeholder="Enter your email or username"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500"
                placeholder="Enter your password"
                required
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-pink-500 text-white rounded-lg font-semibold hover:bg-pink-600 transition-colors disabled:bg-pink-300 flex items-center justify-center gap-2"
            >
              {isLoading ? <><Loader2 className="w-5 h-5 animate-spin" /> Logging in...</> : "Login"}
            </button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-gray-600">
              Don't have an account?{" "}
              <button onClick={() => setActivePage("signup")} className="text-pink-500 font-semibold hover:underline cursor-pointer">
                Sign up
              </button>
            </p>
          </div>

          <div className="mt-4 text-center">
            <button onClick={() => setActivePage("home")} className="text-gray-500 text-sm hover:text-gray-700">
              ← Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  };

  const SignupPage = () => {
    const [formData, setFormData] = useState({
      email: "",
      username: "",
      password: "",
      confirmPassword: "",
      fullName: ""
    });
    const [isLoading, setIsLoading] = useState(false);

    const handleSignup = async (e) => {
      e.preventDefault();

      if (formData.password !== formData.confirmPassword) {
        alert("Passwords don't match!");
        return;
      }

      setIsLoading(true);

      try {
        const response = await apiFetch(`/signup`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: formData.email,
            username: formData.username,
            password: formData.password,
            full_name: formData.fullName || null
          }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.detail || "Signup failed");
        }

        const data = await response.json();
        setAuthToken(data.access_token);
        setCurrentUser(data.user);
        setActivePage("home");
      } catch (error) {
        alert(error.message);
      } finally {
        setIsLoading(false);
      }
    };

    return (
      <div className="flex-1 bg-gradient-to-br from-pink-50 via-white to-pink-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
          <div className="text-center mb-8">
            <img src="/logo.png" alt="EVE-Detect Logo" className="w-20 h-20 mx-auto mb-4 object-contain" />
            <h2 className="text-3xl font-bold text-gray-800">Create Account</h2>
            <p className="text-gray-600 mt-2">Join EVE-Detect for personalized care</p>
          </div>

          <form onSubmit={handleSignup} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Email *</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({...formData, email: e.target.value})}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500"
                placeholder="your.email@example.com"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Username *</label>
              <input
                type="text"
                value={formData.username}
                onChange={(e) => setFormData({...formData, username: e.target.value})}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500"
                placeholder="Choose a username"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Full Name (Optional)</label>
              <input
                type="text"
                value={formData.fullName}
                onChange={(e) => setFormData({...formData, fullName: e.target.value})}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500"
                placeholder="Your full name"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Password *</label>
              <input
                type="password"
                value={formData.password}
                onChange={(e) => setFormData({...formData, password: e.target.value})}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500"
                placeholder="Create a password"
                required
                minLength="6"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Confirm Password *</label>
              <input
                type="password"
                value={formData.confirmPassword}
                onChange={(e) => setFormData({...formData, confirmPassword: e.target.value})}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500"
                placeholder="Confirm your password"
                required
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-pink-500 text-white rounded-lg font-semibold hover:bg-pink-600 transition-colors disabled:bg-pink-300 flex items-center justify-center gap-2"
            >
              {isLoading ? <><Loader2 className="w-5 h-5 animate-spin" /> Creating account...</> : "Sign Up"}
            </button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-gray-600">
              Already have an account?{" "}
              <button onClick={() => setActivePage("login")} className="text-pink-500 font-semibold hover:underline cursor-pointer">
                Login
              </button>
            </p>
          </div>

          <div className="mt-4 text-center">
            <button onClick={() => setActivePage("home")} className="text-gray-500 text-sm hover:text-gray-700">
              ← Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Profile Page Component
  const ProfilePage = () => {
    const [activeTab, setActiveTab] = useState(() => {
      return localStorage.getItem('profileActiveTab') || "chat";
    });
    const [chatHistory, setChatHistory] = useState([]);
    const [predictionHistory, setPredictionHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [avatar, setAvatar] = useState(null);
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [pendingDeleteId, setPendingDeleteId] = useState(null);
    const [chatSortOrder, setChatSortOrder] = useState('newest');
    const [predSortOrder, setPredSortOrder] = useState('newest');

    // Persist active tab selection
    useEffect(() => {
      localStorage.setItem('profileActiveTab', activeTab);
    }, [activeTab]);

    useEffect(() => {
      const fetchHistory = async () => {
        try {
          setLoading(true);
          setError(null);

          // Fetch chat history
          const chatResponse = await apiFetch(`/history/chat`, {
            headers: {
              "Authorization": `Bearer ${authToken}`
            }
          });
          
          if (!chatResponse.ok) throw new Error("Failed to fetch chat history");
          const chatData = await chatResponse.json();
          setChatHistory(chatData.chat_history || []);

          // Fetch prediction history
          const predResponse = await apiFetch(`/history/predictions`, {
            headers: {
              "Authorization": `Bearer ${authToken}`
            }
          });
          
          if (!predResponse.ok) throw new Error("Failed to fetch prediction history");
          const predData = await predResponse.json();
          setPredictionHistory(predData.predictions || []);

          // Fetch avatar
          const avatarRes = await apiFetch(`/me/avatar`, {
            headers: {
              "Authorization": `Bearer ${authToken}`
            }
          });
          if (avatarRes.ok) {
            const avatarData = await avatarRes.json();
            if (avatarData.avatar) {
              setAvatar(`data:${avatarData.content_type};base64,${avatarData.avatar}`);
            } else {
              setAvatar(null);
            }
          }

        } catch (err) {
          console.error("Error fetching history:", err);
          setError(err.message);
        } finally {
          setLoading(false);
        }
      };

      if (authToken) {
        fetchHistory();
      }
    }, [authToken]);

    const formatDate = (dateString) => {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    };

    const handleConfirmDelete = async () => {
      if (!authToken || confirmDeleteId == null) {
        setConfirmDeleteId(null);
        return;
      }
      try {
        setConfirmDeleting(true);
        const res = await apiFetch(`/history/predictions/${confirmDeleteId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) {
          let msg = "Failed to delete entry";
          try {
            const err = await res.json();
            msg = err.detail || msg;
          } catch {}
          alert(msg);
        } else {
          setPredictionHistory((prev) => prev.filter((p) => p.id !== confirmDeleteId));
          setUndoDeleteId(confirmDeleteId);
          setTimeout(() => setUndoDeleteId(null), 5000);
        }
      } catch (e) {
        alert(e.message);
      } finally {
        setConfirmDeleting(false);
        setConfirmDeleteId(null);
      }
    };

    const handleAvatarUpload = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        setAvatarUploading(true);
        const formData = new FormData();
        formData.append("file", file);
        const res = await apiFetch(`/me/avatar`, {
          method: "POST",
          headers: { "Authorization": `Bearer ${authToken}` },
          body: formData
        });
        if (!res.ok) throw new Error("Failed to upload avatar");
        // Refresh avatar
        const avatarRes = await apiFetch(`/me/avatar`, {
          headers: { "Authorization": `Bearer ${authToken}` }
        });
        if (avatarRes.ok) {
          const avatarData = await avatarRes.json();
          if (avatarData.avatar) {
            setAvatar(`data:${avatarData.content_type};base64,${avatarData.avatar}`);
          }
        }
      } catch (err) {
        console.error(err);
        setError(err.message);
      } finally {
        setAvatarUploading(false);
      }
    };

    return (
      <div className="flex-1 bg-gradient-to-br from-pink-50 to-purple-50 p-6">
        <div className="container mx-auto max-w-6xl">
          {/* Header */}
          <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
            <div className="flex items-center gap-4">
              {avatar ? (
                <img src={avatar} alt="avatar" className="w-16 h-16 rounded-full object-cover border border-pink-200" />
              ) : (
                <div className="w-16 h-16 bg-gradient-to-br from-pink-500 to-purple-500 rounded-full flex items-center justify-center">
                  <User className="w-8 h-8 text-white" />
                </div>
              )}
              <div>
                <h1 className="text-3xl font-bold text-gray-800">
                  {currentUser?.full_name || currentUser?.username}
                </h1>
                <p className="text-gray-600">{currentUser?.email}</p>
                <div className="mt-2">
                  <label className="text-xs text-pink-600 font-semibold inline-flex items-center gap-2 cursor-pointer">
                    <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                    {avatarUploading ? "Uploading..." : "Change Photo"}
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="bg-white rounded-xl shadow-lg overflow-hidden">
            <div className="flex border-b border-gray-200">
              <button
                onClick={() => setActiveTab("chat")}
                className={`flex-1 px-6 py-4 font-semibold flex items-center justify-center gap-2 transition-colors ${
                  activeTab === "chat"
                    ? "bg-pink-500 text-white"
                    : "bg-gray-50 text-gray-600 hover:bg-gray-100"
                }`}
              >
                <MessageSquare className="w-5 h-5" />
                Chat History
              </button>
              <button
                onClick={() => setActiveTab("predictions")}
                className={`flex-1 px-6 py-4 font-semibold flex items-center justify-center gap-2 transition-colors ${
                  activeTab === "predictions"
                    ? "bg-pink-500 text-white"
                    : "bg-gray-50 text-gray-600 hover:bg-gray-100"
                }`}
              >
                <Activity className="w-5 h-5" />
                Prediction History
              </button>
            </div>

            {/* Content */}
            <div className="p-6">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-8 h-8 animate-spin text-pink-500" />
                </div>
              ) : error ? (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
                  <AlertCircle className="w-5 h-5 inline mr-2" />
                  {error}
                </div>
              ) : (
                <>
                  {/* Chat History Tab */}
                  {activeTab === "chat" && (
                    <div className="space-y-4">
                      {chatHistory.length === 0 ? (
                        <div className="text-center py-12 text-gray-500">
                          <MessageSquare className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                          <p>No chat history yet. Start a conversation in Risk Assessment!</p>
                        </div>
                      ) : (
                        <>
                          {/* Sort Controls */}
                          <div className="flex items-center justify-between pb-3 border-b border-gray-200">
                            <span className="text-sm font-semibold text-gray-700">Sort by:</span>
                            <div className="flex gap-2">
                              <button
                                onClick={() => setChatSortOrder('newest')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                  chatSortOrder === 'newest'
                                    ? 'bg-pink-500 text-white'
                                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                              >
                                Newest First
                              </button>
                              <button
                                onClick={() => setChatSortOrder('oldest')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                  chatSortOrder === 'oldest'
                                    ? 'bg-pink-500 text-white'
                                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                              >
                                Oldest First
                              </button>
                            </div>
                          </div>
                          <div className="space-y-3">
                          {[...chatHistory].sort((a, b) => {
                            const dateA = new Date(a.created_at);
                            const dateB = new Date(b.created_at);
                            return chatSortOrder === 'newest' ? dateB - dateA : dateA - dateB;
                          }).map((chat, idx, sortedArray) => {
                            // Detect new chat session: when user starts conversation (first msg or after assistant with time gap)
                            const prevChat = idx > 0 ? sortedArray[idx - 1] : null;
                            const timeDiff = prevChat ? Math.abs((new Date(chat.created_at) - new Date(prevChat.created_at)) / 1000) : 0; // seconds
                            const isNewSession = chat.role === "user" && (
                              idx === 0 || // First message
                              (prevChat.role === "assistant" && timeDiff > 30) // User msg after assistant with 30s+ gap
                            );
                            
                            return (
                              <React.Fragment key={chat.id}>
                                {isNewSession && (
                                  <div className="flex items-center gap-3 py-3 my-2">
                                    <div className="flex-1 h-px bg-gradient-to-r from-transparent via-pink-300 to-transparent"></div>
                                    <span className="text-xs font-semibold text-pink-600 bg-pink-50 px-4 py-1.5 rounded-full flex items-center gap-1.5 border border-pink-200 shadow-sm">
                                      <MessageSquare className="w-3.5 h-3.5" />
                                      New Chat Session
                                    </span>
                                    <div className="flex-1 h-px bg-gradient-to-r from-transparent via-pink-300 to-transparent"></div>
                                  </div>
                                )}
                                <div
                                  className={`p-4 rounded-lg ${
                                    chat.role === "user"
                                      ? "bg-pink-50 border border-pink-200"
                                      : "bg-purple-50 border border-purple-200"
                                  }`}
                                >
                                  <div className="flex items-center gap-2 mb-2">
                                    {chat.role === "user" ? (
                                      <User className="w-4 h-4 text-pink-600" />
                                    ) : (
                                      <MessageSquare className="w-4 h-4 text-purple-600" />
                                    )}
                                    <span className="font-semibold text-sm text-gray-700">
                                      {chat.role === "user" ? "You" : "EVE Assistant"}
                                    </span>
                                    <span className="text-xs text-gray-500 ml-auto flex items-center gap-1">
                                      <Clock className="w-3 h-3" />
                                      {formatDate(chat.created_at)}
                                    </span>
                                  </div>
                                  <p className="text-gray-700 text-sm whitespace-pre-wrap">
                                    {chat.content}
                                  </p>
                                </div>
                              </React.Fragment>
                            );
                          })}
                        </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Prediction History Tab */}
                  {activeTab === "predictions" && (
                    <div className="space-y-4">
                      {predictionHistory.length === 0 ? (
                        <div className="text-center py-12 text-gray-500">
                          <Activity className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                          <p>No prediction history yet. Run a screening to see results here.</p>
                        </div>
                      ) : (
                        <>
                          {/* Sort Controls */}
                          <div className="flex items-center justify-between pb-3 border-b border-gray-200">
                            <span className="text-sm font-semibold text-gray-700">Sort by:</span>
                            <div className="flex gap-2">
                              <button
                                onClick={() => setPredSortOrder('newest')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                  predSortOrder === 'newest'
                                    ? 'bg-pink-500 text-white'
                                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                              >
                                Newest First
                              </button>
                              <button
                                onClick={() => setPredSortOrder('oldest')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                  predSortOrder === 'oldest'
                                    ? 'bg-pink-500 text-white'
                                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                              >
                                Oldest First
                              </button>
                              <button
                                onClick={() => setPredSortOrder('cancer-type')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                  predSortOrder === 'cancer-type'
                                    ? 'bg-pink-500 text-white'
                                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                              >
                                Cancer Type
                              </button>
                            </div>
                          </div>
                        <div className="space-y-3">
                          {[...predictionHistory].sort((a, b) => {
                            if (predSortOrder === 'cancer-type') {
                              return a.cancer_type.localeCompare(b.cancer_type);
                            }
                            const dateA = new Date(a.created_at);
                            const dateB = new Date(b.created_at);
                            return predSortOrder === 'newest' ? dateB - dateA : dateA - dateB;
                          }).map((pred) => (
                            <div
                              key={pred.id}
                              className="w-full bg-white border border-gray-200 hover:border-pink-300 hover:shadow-sm transition-all rounded-xl p-3 flex gap-3 items-center"
                            >
                          {pred.image ? (
                            <img
                              src={`data:${pred.image_content_type};base64,${pred.image}`}
                              alt={`${pred.cancer_type} scan`}
                              className="w-14 h-14 rounded-lg object-cover border"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-lg bg-pink-50 border border-pink-100 flex items-center justify-center">
                              <Activity className="w-5 h-5 text-pink-500" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold px-2 py-0.5 bg-pink-100 text-pink-700 rounded-full uppercase">
                                {pred.cancer_type}
                              </span>
                              <span className="text-[10px] text-gray-500 flex items-center gap-1">
                                <Calendar className="w-3 h-3" /> {formatDate(pred.created_at)}
                              </span>
                            </div>
                            <div className="text-sm font-medium text-gray-800 truncate">
                              {pred.prediction}
                            </div>
                            <div className="text-[11px] text-gray-500 flex items-center gap-2 mt-1">
                              <span>Confidence: {Number(pred.confidence).toFixed(1)}%</span>
                              {pred.confidence_band && (
                                <span
                                  className={
                                    `inline-block px-2 py-0.5 rounded-full text-[10px] ` +
                                    (pred.confidence_band === "high"
                                      ? "bg-green-100 text-green-700"
                                      : pred.confidence_band === "moderate"
                                      ? "bg-blue-100 text-blue-700"
                                      : "bg-amber-100 text-amber-700")
                                  }
                                >
                                  {pred.confidence_band}
                                </span>
                              )}
                            </div>
                            {pred.confidence_note && (
                              <div className="mt-1 text-[10px] text-gray-600">{pred.confidence_note}</div>
                            )}
                            <div className="mt-2 w-full bg-gray-200 rounded-full h-2">
                              <div
                                className="bg-pink-500 h-2 rounded-full"
                                style={{ width: `${Math.min(100, Math.max(0, Number(pred.confidence)))}%` }}
                              />
                            </div>
                          </div>
                          <button
                            title="Delete"
                            onClick={() => {
                              if (!authToken) {
                                alert("Please login to manage history.");
                                return;
                              }
                              setPendingDeleteId(pred.id);
                              setDeleteModalOpen(true);
                            }}
                            className="ml-auto p-2 rounded hover:bg-red-50 text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                        </div>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Delete Confirmation Modal */}
          {deleteModalOpen && (
            <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 transform transition-all">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                    <AlertCircle className="w-6 h-6 text-red-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-gray-800">Delete Screening Entry?</h3>
                    <p className="text-sm text-gray-500">This action cannot be undone</p>
                  </div>
                </div>
                <p className="text-gray-600 mb-6">
                  Are you sure you want to delete this screening result? This will permanently remove it from your history.
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setDeleteModalOpen(false);
                      setPendingDeleteId(null);
                    }}
                    className="flex-1 px-4 py-3 bg-gray-100 text-gray-700 rounded-xl font-semibold hover:bg-gray-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        const res = await apiFetch(`/history/predictions/${pendingDeleteId}`, {
                          method: "DELETE",
                          headers: { Authorization: `Bearer ${authToken}` },
                        });
                        if (!res.ok) {
                          let errMsg = "Failed to delete entry";
                          try {
                            const err = await res.json();
                            errMsg = err.detail || errMsg;
                          } catch {}
                          throw new Error(errMsg);
                        }
                        setPredictionHistory((prev) => prev.filter((p) => p.id !== pendingDeleteId));
                        setDeleteModalOpen(false);
                        setPendingDeleteId(null);
                      } catch (e) {
                        alert(e.message);
                        setDeleteModalOpen(false);
                      }
                    }}
                    className="flex-1 px-4 py-3 bg-red-500 text-white rounded-xl font-semibold hover:bg-red-600 transition-colors flex items-center justify-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Back Button */}
          <div className="mt-6 text-center">
            <button
              onClick={() => setActivePage("home")}
              className="text-gray-600 hover:text-gray-800 font-semibold"
            >
              ← Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderPage = () => {
    if (activePage === "home") return <HomePage />;
    if (activePage === "login") return <LoginPage />;
    if (activePage === "signup") return <SignupPage />;
    if (activePage === "profile") return <ProfilePage key="profile" />;
    if (activePage === "risk") return <RiskCalculatorPage />;
    const cancer = cancerTypes.find((c) => c.id === activePage);
    return cancer ? <CancerDetectionPage key={cancer.id} type={cancer.id} /> : <HomePage />;
  };

  return (
    <>
      <div className="min-h-screen flex flex-col">
        <nav className="bg-white shadow-md sticky top-0 z-50">
          <div className="container mx-auto px-6 py-4 flex justify-between items-center">
            <div onClick={() => setActivePage("home")} className="flex items-center gap-3 cursor-pointer">
              <img src="/logo.png" alt="EVE-Detect Logo" className="w-12 h-12 object-contain" />
              <span className="text-2xl font-bold text-gray-800">EVE-Detect</span>
            </div>
            <div className="flex gap-6 items-center">
              <button onClick={() => setActivePage("home")} className={`font-semibold cursor-pointer ${activePage === 'home' ? 'text-pink-500' : 'text-gray-700 hover:text-pink-500'}`}>Home</button>
              <button onClick={() => setActivePage("risk")} className={`font-semibold cursor-pointer ${activePage === 'risk' ? 'text-pink-500' : 'text-gray-700 hover:text-pink-500'}`}>Risk Assessment</button>
              {cancerTypes.map((cancer) => (
                <button key={cancer.id} onClick={() => setActivePage(cancer.id)} className={`font-semibold cursor-pointer ${activePage === cancer.id ? 'text-pink-500' : 'text-gray-700 hover:text-pink-500'}`}>
                  {cancer.name}
                </button>
              ))}
              {authToken ? (
                <div className="flex items-center gap-3 ml-4 pl-4 border-l border-gray-300">
                  <button 
                    onClick={() => setActivePage("profile")} 
                    className={`flex items-center gap-2 text-sm px-3 py-2 rounded-lg transition-colors ${
                      activePage === 'profile' 
                        ? 'bg-pink-100 text-pink-600' 
                        : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <User className="w-4 h-4" />
                    <span className="font-medium">{currentUser?.username}</span>
                  </button>
                  <button onClick={logout} className="flex items-center gap-2 px-4 py-2 bg-pink-500 text-white rounded-lg font-semibold hover:bg-pink-600 transition-colors text-sm">
                    <LogOut className="w-4 h-4" /> Logout
                  </button>
                </div>
              ) : (
                <button onClick={() => setActivePage("login")} className="px-6 py-2 bg-pink-500 text-white rounded-lg font-semibold hover:bg-pink-600 transition-colors ml-4">
                  Login
                </button>
              )}
            </div>
          </div>
        </nav>

        <div className="bg-amber-50 border-b border-amber-200 py-2 px-6">
          <div className="container mx-auto flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <p className="text-[10px] md:text-xs text-amber-800 font-medium text-center leading-tight">
              <span className="font-bold uppercase">Medical Disclaimer:</span> Decision-support tool only.
            </p>
          </div>
        </div>

        <main className="flex-1 flex flex-col">
          {renderPage()}
        </main>
      </div>
    </>
  );
};

export default App;