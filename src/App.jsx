import React, { useState, useRef } from "react";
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
} from "lucide-react";

const App = () => {
  const [activePage, setActivePage] = useState("home");

  // References for scrolling
  const servicesRef = useRef(null);
  const aboutRef = useRef(null);

  const cancerTypes = [
    { id: "breast", name: "Breast Cancer", icon: "🎗️" },
    { id: "cervical", name: "Cervical Cancer", icon: "🔬" },
    { id: "lung", name: "Lung Cancer", icon: "🩺" },
  ];

  const scrollToSection = (elementRef) => {
    if (elementRef.current) {
      window.scrollTo({
        top: elementRef.current.offsetTop - 80,
        behavior: "smooth",
      });
    }
  };

  const RiskCalculatorPage = () => {
    const [messages, setMessages] = useState([
      { 
        role: "ai", 
        content: "Welcome to the EVE Risk Assessment Assistant. I can analyze your lifestyle factors and genetic history to identify potential risk correlations. How can I help you today?" 
      }
    ]);
    const [input, setInput] = useState("");
    const [isTyping, setIsTyping] = useState(false);

    const quickPrompts = [
      "Analyze my family history of breast cancer",
      "Assess lung risk for a former smoker",
      "Genetic factors in cervical health",
    ];

    const handleSend = async (text) => {
      const messageText = text || input;
      if (!messageText.trim()) return;

      // 1. Add User Message to UI
      const userMessage = { role: "user", content: messageText };
      setMessages((prev) => [...prev, userMessage]);
      setInput("");
      setIsTyping(true);

      try {
        // 2. Make the API request to FastAPI
        const response = await fetch("http://localhost:8000/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: messageText,
            // Send previous messages so Gemini remembers the conversation context
            history: messages.map(m => ({
              role: m.role === "ai" ? "model" : "user",
              content: m.content
            })),
          }),
        });

        if (!response.ok) {
          throw new Error("Network response was not ok");
        }

        const data = await response.json();

        // 3. Add AI Response to UI
        setMessages((prev) => [...prev, { role: "ai", content: data.response }]);
      } catch (error) {
        console.error("Connection Error:", error);
        setMessages((prev) => [...prev, { 
          role: "ai", 
          content: "I'm having trouble connecting to the server. Please ensure the backend is running!" 
        }]);
      } finally {
        setIsTyping(false);
      }
    };
    return (
      <div className="flex-1 bg-pink-50 p-6 flex flex-col items-center justify-center">
        <div className="w-full max-w-3xl">
          <button onClick={() => {setActivePage("home");}} className="flex items-center text-pink-500 hover:text-pink-600 mb-6 font-semibold">
                <ChevronLeft className="w-5 h-5" /> Back to Home
          </button>
          <div className="bg-white rounded-3xl shadow-xl overflow-hidden flex flex-col h-[650px] w-full">
            <div className="bg-pink-500 p-6 text-white flex items-center gap-4">
              <div className="bg-white/20 p-2 rounded-lg">
                <MessageSquare className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-bold text-xl leading-none">EVE Risk AI</h2>
                <p className="text-pink-100 text-xs mt-1 font-medium">Lifestyle & Genetic Analysis Bot</p>
              </div>
            </div>

            <div className="p-4 bg-pink-50/50 border-b border-pink-100">
              <p className="text-sm text-pink-700 leading-relaxed italic">
                "Tell me about your daily habits, exercise, diet, or family medical history. 
                I use diagnostic logic to cross-reference your inputs with known oncology risk markers."
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-white">
              {messages.map((msg, idx) => (
                <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] p-4 rounded-2xl ${
                    msg.role === "user" 
                    ? "bg-pink-500 text-white rounded-tr-none shadow-md shadow-pink-100" 
                    : "bg-gray-100 text-gray-800 rounded-tl-none border border-gray-200"
                  }`}>
                    <p className="text-sm leading-relaxed">{msg.content}</p>
                  </div>
                </div>
              ))}
              {isTyping && (
                <div className="flex justify-start">
                  <div className="bg-gray-100 p-4 rounded-2xl flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-pink-500" />
                    <span className="text-xs text-gray-500">EVE AI is calculating risk...</span>
                  </div>
                </div>
              )}
            </div>

            {!isTyping && messages.length < 3 && (
              <div className="px-6 py-2 flex flex-wrap gap-2 bg-white">
                {quickPrompts.map((prompt, i) => (
                  <button 
                    key={i} 
                    onClick={() => handleSend(prompt)}
                    className="text-[11px] font-semibold bg-white border border-pink-200 text-pink-600 px-3 py-1.5 rounded-full hover:bg-pink-500 hover:text-white transition-all"
                  >
                    + {prompt}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="p-4 border-t border-gray-100 flex gap-2 bg-gray-50">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Describe your health history or habits..."
                className="flex-1 p-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-pink-500 text-sm bg-white"
              />
              <button type="submit" className="bg-pink-500 text-white p-3 rounded-xl hover:bg-pink-600 transition-shadow">
                <Send className="w-5 h-5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  };

  const HomePage = () => (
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
              <button onClick={() => scrollToSection(servicesRef)} className="px-8 py-3 bg-pink-500 text-white rounded-lg font-semibold hover:bg-pink-600 transition-colors shadow-lg">
                Get Started
              </button>
              <button onClick={() => scrollToSection(aboutRef)} className="px-8 py-3 border-2 border-pink-500 text-pink-500 rounded-lg font-semibold hover:bg-pink-50 transition-colors">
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
  );

  const CancerDetectionPage = ({ type }) => {
    const cancer = cancerTypes.find((c) => c.id === type);
    
    const [localUploadedImage, setLocalUploadedImage] = useState(null);
    const [selectedFile, setSelectedFile] = useState(null); 
    const [localAnalysisResult, setLocalAnalysisResult] = useState(null);
    const [isPredicting, setIsPredicting] = useState(false);
    const [showResult, setShowResult] = useState(false);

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
      if (!selectedFile) return;

      setIsPredicting(true);
      const formData = new FormData();
      formData.append("file", selectedFile);

      try {
        const response = await fetch(`http://localhost:8000/predict/${type}`, {
          method: "POST",
          body: formData,
        });

        if (!response.ok) throw new Error("Analysis failed");

        const data = await response.json();
        setLocalAnalysisResult({
          confidence: data.confidence,
          prediction: data.prediction,
          explanation: data.explanation, 
        });
        setShowResult(true);
      } catch (error) {
        console.error("Error:", error);
        alert("Backend is not responding. Ensure your FastAPI server is running.");
      } finally {
        setIsPredicting(false);
      }
    };

    return (
      <div className="flex-1 bg-gradient-to-br from-pink-50 via-white to-pink-50 p-8">
        <div className="max-w-4xl mx-auto">
          <button onClick={() => setActivePage("home")} className="flex items-center text-pink-500 hover:text-pink-600 mb-6 font-semibold">
            <ChevronLeft className="w-5 h-5" /> Back to Home
          </button>
          
          <div className="text-center mb-8">
            <div className="text-6xl mb-4">{cancer.icon}</div>
            <h1 className="text-4xl font-bold text-gray-800 mb-3">{cancer.name} Detection</h1>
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
                    <div className="p-4 bg-pink-50 rounded-lg flex justify-between">
                      <span className="font-semibold text-gray-700">Prediction:</span>
                      <span className="text-pink-600 font-bold">{localAnalysisResult.prediction}</span>
                    </div>
                    <div className="p-4 bg-pink-50 rounded-lg flex justify-between">
                      <span className="font-semibold text-gray-700">Confidence:</span>
                      <span className="text-pink-600 font-bold">{localAnalysisResult.confidence}%</span>
                    </div>
                    <div className="bg-pink-50 p-4 rounded-lg border border-pink-100">
                      <h4 className="font-bold text-gray-800 mb-2 underline italic flex items-center gap-2">Rationale</h4>
                      <p className="text-gray-600 text-sm leading-relaxed">{localAnalysisResult.explanation}</p>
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

  const renderPage = () => {
    if (activePage === "home") return <HomePage />;
    if (activePage === "risk") return <RiskCalculatorPage />;
    const cancer = cancerTypes.find((c) => c.id === activePage);
    return cancer ? <CancerDetectionPage key={cancer.id} type={cancer.id} /> : <HomePage />;
  };

  return (
    <div className="min-h-screen flex flex-col">
      <nav className="bg-white shadow-md sticky top-0 z-50">
        <div className="container mx-auto px-6 py-4 flex justify-between items-center">
          <div onClick={() => setActivePage("home")} className="flex items-center gap-3 cursor-pointer">
            <div className="w-10 h-10 bg-pink-500 rounded-lg flex items-center justify-center text-white font-bold">E</div>
            <span className="text-2xl font-bold text-gray-800">EVE-Detect</span>
          </div>
          <div className="flex gap-6">
            <button onClick={() => setActivePage("home")} className={`font-semibold ${activePage === 'home' ? 'text-pink-500' : 'text-gray-700 hover:text-pink-500'}`}>Home</button>
            <button onClick={() => setActivePage("risk")} className={`font-semibold ${activePage === 'risk' ? 'text-pink-500' : 'text-gray-700 hover:text-pink-500'}`}>Risk Assessment</button>
            {cancerTypes.map((cancer) => (
              <button key={cancer.id} onClick={() => setActivePage(cancer.id)} className={`font-semibold ${activePage === cancer.id ? 'text-pink-500' : 'text-gray-700 hover:text-pink-500'}`}>
                {cancer.name}
              </button>
            ))}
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
  );
};

export default App;