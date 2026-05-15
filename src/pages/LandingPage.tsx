import React from "react";
import { Link } from "react-router-dom";
import { 
  GraduationCap, 
  ArrowRight, 
  ShieldCheck, 
  Zap, 
  Repeat, 
  BrainCircuit, 
  Fingerprint, 
  Activity, 
  Sparkles 
} from "lucide-react";
import { motion } from "motion/react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EEF2FF] via-[#F8FAFC] to-[#E0F2FE] relative overflow-hidden">
      {/* Ambient Glows */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none -z-0">
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-indigo-600/20 blur-[120px] rounded-full" />
        <div className="absolute top-1/2 -right-48 w-80 h-80 bg-purple-600/10 blur-[120px] rounded-full" />
      </div>

      <nav className="max-w-7xl mx-auto px-6 h-28 flex items-center justify-between relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-600/20">
            <GraduationCap className="text-white w-6 h-6" />
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-2xl tracking-tight text-white leading-none">Ekalavya</span>
            <span className="text-[9px] font-bold text-slate-600 uppercase tracking-[0.2em] mt-1.5">Learning Beyond Limits</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <Link to="/login" className="px-6 py-2.5 text-[10px] font-bold text-slate-500 border border-white/70 rounded-2xl hover:bg-white/10 hover:text-white transition-all uppercase tracking-widest bg-white/75 backdrop-blur-md">
            Enter App
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-24 pb-32 flex flex-col items-center text-center relative z-10">
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-500/5 border border-indigo-500/10 mb-10 shadow-inner"
        >
          <Zap className="w-3.5 h-3.5 text-indigo-400 fill-indigo-400" />
          <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-[0.3em]">AI-Powered Personalized Mastery</span>
        </motion.div>
        
        <motion.div
           initial={{ opacity: 0, y: 20 }}
           animate={{ opacity: 1, y: 0 }}
           transition={{ delay: 0.1 }}
        >
          <h1 className="text-6xl md:text-8xl font-bold tracking-tight text-white mb-8 max-w-5xl leading-[0.95]">
            Ekalavya
          </h1>
          <h2 className="text-3xl md:text-5xl font-bold text-indigo-100/30 tracking-tight mb-12">
             Learning Beyond Limits
          </h2>
        </motion.div>

        <motion.p 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-lg md:text-xl text-slate-500 mb-12 max-w-3xl leading-relaxed font-medium"
        >
          An AI-powered adaptive learning and verifiable mastery platform that personalizes education and proves real understanding through Socratic mentoring.
        </motion.p>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="flex flex-col sm:flex-row items-center gap-6"
        >
          <Link to="/login" className="px-10 py-5 bg-indigo-600 text-white rounded-3xl font-bold flex items-center gap-3 hover:bg-indigo-500 transition-all hover:scale-[1.05] shadow-2xl shadow-indigo-600/30 uppercase tracking-[0.2em] text-xs">
            Student Portal
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link to="/login" className="px-10 py-5 bg-white/[0.04] text-white border border-white/70 rounded-3xl font-bold flex items-center gap-3 hover:bg-white/10 transition-all hover:scale-[1.05] backdrop-blur-xl uppercase tracking-[0.2em] text-xs">
            Teacher Portal
          </Link>
        </motion.div>

        {/* Dashboard Mockup Area */}
        <motion.div
           initial={{ opacity: 0, y: 100 }}
           animate={{ opacity: 1, y: 0 }}
           transition={{ delay: 0.6, duration: 1, ease: "easeOut" }}
           className="mt-28 w-full p-2 bg-white/5 border border-white/70 rounded-[2rem] relative group"
        >
           <div className="absolute inset-0 bg-indigo-500/10 blur-[100px] opacity-0 group-hover:opacity-100 transition-opacity duration-1000 -z-10" />
           <div className="w-full aspect-[16/8] bg-white/85 border border-white/70 rounded-[2rem] overflow-hidden relative shadow-2xl backdrop-blur-sm">
             <div className="absolute inset-0 flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                  <div className="w-16 h-16 bg-indigo-600 rounded-3xl flex items-center justify-center animate-pulse shadow-2xl shadow-indigo-600/50">
                    <Sparkles className="w-8 h-8 text-white" />
                  </div>
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.5em] animate-pulse">Initializing Interface</span>
                </div>
             </div>
           </div>
        </motion.div>
      </section>

      {/* Features Grid */}
      <section id="features" className="py-40 px-6 border-t border-white/70 relative z-10 bg-black/10">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-24 space-y-4">
            <h2 className="text-4xl md:text-5xl font-bold text-white tracking-tight">Built for Mastery.</h2>
            <p className="text-slate-600 max-w-2xl mx-auto text-base font-medium leading-relaxed tracking-wide">
              We focus on the reasoning, breaking down complex barriers between you and true understanding with verifiable proof.
            </p>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            <FeatureCard 
              icon={<Fingerprint className="w-5 h-5 text-indigo-400" />}
              label="Learning DNA"
              title="Cognitive Fingerprint"
              description="A real-time mapping of your unique learning patterns, struggle points, and mastery moments."
            />
            <FeatureCard 
              icon={<BrainCircuit className="w-5 h-5 text-indigo-400" />}
              label="Socratic Mentor"
              title="Guided Discovery"
              description="An AI advisor that leads you to discovery through questioning, refusing to give simple answers."
            />
            <FeatureCard 
              icon={<Repeat className="w-5 h-5 text-indigo-400" />}
              label="AI Tutor-Flip"
              title="Teach to Master"
              description="Prove your understanding by explaining concepts back to the AI. The ultimate test of logic."
            />
            <FeatureCard 
              icon={<ShieldCheck className="w-5 h-5 text-indigo-400" />}
              label="Proof of Thought"
              title="Verifiable Reasoning"
              description="Generate cryptographically verifiable evidence of your authentic learning journey and effort."
            />
            <FeatureCard 
              icon={<Zap className="w-5 h-5 text-indigo-400" />}
              label="Teacher Intelligence"
              title="Real-time Alerts"
              description="Teachers get instant notifications when students hit specific cognitive roadblocks or milestones."
            />
             <FeatureCard 
              icon={<Activity className="w-5 h-5 text-indigo-400" />}
              label="Adaptive Pace"
              title="Dynamic Learning"
              description="The platform adjusts difficulty and content delivery based on your confidence and memory retention."
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-24 px-6 border-t border-white/70 bg-white/75 relative z-10">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-600/20">
              <GraduationCap className="text-white w-6 h-6" />
            </div>
            <div>
              <span className="font-bold text-2xl tracking-tight text-white block leading-none">Ekalavya</span>
              <span className="text-[9px] font-bold text-slate-500 uppercase tracking-[0.2em] mt-1.5">Tomorrow's Intelligence</span>
            </div>
          </div>
          <div className="flex flex-col items-center md:items-end gap-2">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.3em]">© 2024 Ekalavya. Made for the next generation of thinkers.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({ icon, label, title, description }: { icon: React.ReactNode, label: string, title: string, description: string }) {
  return (
    <div className="bg-white/75 p-8 rounded-[2rem] border border-white/70 hover:border-white/20 transition-all duration-500 hover:bg-white/[0.04] group relative overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-600/5 blur-3xl -mr-16 -mt-16 group-hover:bg-indigo-600/10 transition-colors" />
      
      <div className="w-12 h-12 bg-[#1A1F2E] rounded-2xl flex items-center justify-center mb-8 border border-white/70 shadow-xl group-hover:scale-110 transition-transform duration-500">
        {icon}
      </div>
      <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-[0.3em] mb-3 block">{label}</span>
      <h3 className="text-2xl font-bold text-white mb-4 tracking-tight leading-tight">{title}</h3>
      <p className="text-slate-600 text-sm leading-relaxed font-medium group-hover:text-slate-500 transition-colors">{description}</p>
    </div>
  );
}

