"use client"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useToast } from "@/hooks/use-toast"
import { Toaster } from "@/components/ui/toaster"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Moon, Sun, Box, Eye, EyeOff, Copy, Trash2, ChevronDown, LayoutGrid, List, QrCode, Shield } from "lucide-react"
import { generateMnemonic, mnemonicToSeedSync, mnemonicToEntropy } from "bip39"
import { Keypair } from "@solana/web3.js"
import { Bip32PrivateKey } from "@stricahq/bip32ed25519"
import { ethers } from "ethers"

interface Wallet {
  id: string
  publicKey: string
  privateKey: string
  type: "solana" | "ethereum"
}

export default function Home() {
  const [isDark, setIsDark] = useState(true)
  const [mnemonic, setMnemonic] = useState<string[]>([])
  const [showMnemonic, setShowMnemonic] = useState(false)
  const [solanaWallets, setSolanaWallets] = useState<Wallet[]>([])
  const [ethereumWallets, setEthereumWallets] = useState<Wallet[]>([])
  const [visiblePrivateKeys, setVisiblePrivateKeys] = useState<Set<string>>(new Set())
  const [layout, setLayout] = useState<"list" | "grid">("list")
  const [copiedItem, setCopiedItem] = useState<string>("")
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [clearModalOpen, setClearModalOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<{ id: string; type: "solana" | "ethereum" } | null>(null)
  const [pendingClear, setPendingClear] = useState<"solana" | "ethereum" | null>(null)
  const [deletingWallets, setDeletingWallets] = useState<Set<string>>(new Set())
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [onboardingStep, setOnboardingStep] = useState(0)
  const [qrModalOpen, setQrModalOpen] = useState(false)
  const [qrWalletData, setQrWalletData] = useState<{ publicKey: string; type: string } | null>(null)

  const [securityMode, setSecurityMode] = useState(true)
  const [secureCopyModalOpen, setSecureCopyModalOpen] = useState(false)
  const [pendingCopy, setPendingCopy] = useState<{ text: string; message: string; itemId?: string } | null>(null)
  const autoHideTimers = useRef<Map<string, NodeJS.Timeout>>(new Map())

  const { toast } = useToast()

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark")
    } else {
      document.documentElement.classList.remove("dark")
    }
  }, [isDark])

  useEffect(() => {
    const hasSeenOnboarding = localStorage.getItem("kuber-onboarding")
    const savedMnemonic = localStorage.getItem("kuber-master-mnemonic")
    const savedSolanaWallets = localStorage.getItem("kuber-solana-wallets")
    const savedEthereumWallets = localStorage.getItem("kuber-ethereum-wallets")
    const savedSecurityMode = localStorage.getItem("securityMode")

    if (savedSecurityMode !== null) {
      setSecurityMode(savedSecurityMode === "true")
    }

    if (savedMnemonic) {
      setMnemonic(JSON.parse(savedMnemonic))
    } else {
      const newMnemonic = generateMnemonic()
      const words = newMnemonic.split(" ")
      setMnemonic(words)
      localStorage.setItem("kuber-master-mnemonic", JSON.stringify(words))
      setShowMnemonic(true)
    }

    if (!hasSeenOnboarding) {
      setTimeout(() => setShowOnboarding(true), 500)
    }

    if (savedSolanaWallets) {
      setSolanaWallets(JSON.parse(savedSolanaWallets))
    }

    if (savedEthereumWallets) {
      setEthereumWallets(JSON.parse(savedEthereumWallets))
    }
  }, [])

  useEffect(() => {
    localStorage.setItem("securityMode", securityMode.toString())
  }, [securityMode])

  useEffect(() => {
    return () => {
      autoHideTimers.current.forEach((timer) => clearTimeout(timer))
      autoHideTimers.current.clear()
    }
  }, [])

  const copyToClipboard = (text: string, message: string, itemId?: string) => {
    if (securityMode && (message.includes("Private key") || message.includes("Secret phrase"))) {
      setPendingCopy({ text, message, itemId })
      setSecureCopyModalOpen(true)
    } else {
      performCopy(text, message, itemId)
    }
  }

  const performCopy = (text: string, message: string, itemId?: string) => {
    navigator.clipboard.writeText(text)
    if (itemId) {
      setCopiedItem(itemId)
      setTimeout(() => setCopiedItem(""), 500)
    }
    toast({
      title: message,
      duration: 2000,
    })
  }

  const confirmSecureCopy = () => {
    if (pendingCopy) {
      performCopy(pendingCopy.text, pendingCopy.message, pendingCopy.itemId)
    }
    setSecureCopyModalOpen(false)
    setPendingCopy(null)
  }

  const generateSolanaWallet = async () => {
    const entropy = mnemonicToEntropy(mnemonic.join(" "))
    const rootKey = await Bip32PrivateKey.fromEntropy(Buffer.from(entropy, "hex"))

    const accountIndex = solanaWallets.length

    const derivedKey = rootKey
      .derive(0x80000000 + 44)
      .derive(0x80000000 + 501)
      .derive(0x80000000 + accountIndex)
      .derive(0x80000000 + 0)
      .toPrivateKey()

    const privateKeyBytes = derivedKey.toBytes()
    const keypair = Keypair.fromSeed(privateKeyBytes.slice(0, 32))

    const wallet: Wallet = {
      id: `solana-${Date.now()}`,
      publicKey: keypair.publicKey.toBase58(),
      privateKey: Buffer.from(keypair.secretKey).toString("hex"),
      type: "solana",
    }

    const newWallets = [...solanaWallets, wallet]
    setSolanaWallets(newWallets)
    localStorage.setItem("kuber-solana-wallets", JSON.stringify(newWallets))

    toast({
      title: "Wallet added successfully",
      duration: 2000,
      className:
  "bg-green-500/20 backdrop-blur-md text-green-300 border border-green-500/30"
    })
  }

  const generateEthereumWallet = () => {
    const seed = mnemonicToSeedSync(mnemonic.join(" "))
    const path = `m/44'/60'/${ethereumWallets.length}'/0`
    const hdNode = ethers.HDNodeWallet.fromSeed(seed)
    const derivedNode = hdNode.derivePath(path)

    const wallet: Wallet = {
      id: `ethereum-${Date.now()}`,
      publicKey: derivedNode.address,
      privateKey: derivedNode.privateKey,
      type: "ethereum",
    }

    const newWallets = [...ethereumWallets, wallet]
    setEthereumWallets(newWallets)
    localStorage.setItem("kuber-ethereum-wallets", JSON.stringify(newWallets))

    toast({
      title: "Wallet added successfully",
      duration: 2000,
      className:
  "bg-green-500/20 backdrop-blur-md text-green-300 border border-green-500/30"
    })
  }

  const handleClearWallets = (type: "solana" | "ethereum") => {
    setPendingClear(type)
    setClearModalOpen(true)
  }

  const confirmClearWallets = () => {
    if (!pendingClear) return

    if (pendingClear === "solana") {
      setSolanaWallets([])
      localStorage.removeItem("kuber-solana-wallets")
    } else {
      setEthereumWallets([])
      localStorage.removeItem("kuber-ethereum-wallets")
    }
    toast({
      title: "All wallets cleared",
      duration: 2000,
      className:
  "bg-red-500/20 backdrop-blur-md text-red-300 border border-red-500/30"

    })
    setClearModalOpen(false)
    setPendingClear(null)
  }

  const handleDeleteWallet = (id: string, type: "solana" | "ethereum") => {
    setPendingDelete({ id, type })
    setDeleteModalOpen(true)
  }

  const confirmDeleteWallet = () => {
    if (!pendingDelete) return

    const { id, type } = pendingDelete

    setDeletingWallets((prev) => new Set(prev).add(id))

    setTimeout(() => {
      if (type === "solana") {
        const newWallets = solanaWallets.filter((w) => w.id !== id)
        setSolanaWallets(newWallets)
        localStorage.setItem("kuber-solana-wallets", JSON.stringify(newWallets))
      } else {
        const newWallets = ethereumWallets.filter((w) => w.id !== id)
        setEthereumWallets(newWallets)
        localStorage.setItem("kuber-ethereum-wallets", JSON.stringify(newWallets))
      }
      setVisiblePrivateKeys((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
      setDeletingWallets((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
      if (autoHideTimers.current.has(id)) {
        clearTimeout(autoHideTimers.current.get(id)!)
        autoHideTimers.current.delete(id)
      }
      toast({
        title: "Wallet deleted",
        duration: 2000,
        // variant: "destructive",
         className:
  "bg-red-500/20 backdrop-blur-md text-red-300 border border-red-500/30"

      })
    }, 300)

    setDeleteModalOpen(false)
    setPendingDelete(null)
  }

  const togglePrivateKeyVisibility = (id: string) => {
    setVisiblePrivateKeys((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
        // Clear timer if hiding manually
        if (autoHideTimers.current.has(id)) {
          clearTimeout(autoHideTimers.current.get(id)!)
          autoHideTimers.current.delete(id)
        }
      } else {
        next.add(id)
        // Set auto-hide timer if security mode is on
        if (securityMode) {
          if (autoHideTimers.current.has(id)) {
            clearTimeout(autoHideTimers.current.get(id)!)
          }
          const timer = setTimeout(() => {
            setVisiblePrivateKeys((prev) => {
              const updated = new Set(prev)
              updated.delete(id)
              return updated
            })
            autoHideTimers.current.delete(id)
            toast({
              title: "Hidden again for your safety.",
              duration: 2000,
            })
          }, 6000)
          autoHideTimers.current.set(id, timer)
        }
      }
      return next
    })
  }

  const toggleMnemonic = () => {
    setShowMnemonic((prev) => {
      const newState = !prev
      if (newState && securityMode) {
        // Set auto-hide timer for mnemonic
        if (autoHideTimers.current.has("mnemonic")) {
          clearTimeout(autoHideTimers.current.get("mnemonic")!)
        }
        const timer = setTimeout(() => {
          setShowMnemonic(false)
          autoHideTimers.current.delete("mnemonic")
          toast({
            title: "Hidden again for your safety.",
            duration: 2000,
          })
        }, 6000)
        autoHideTimers.current.set("mnemonic", timer)
      } else if (!newState && autoHideTimers.current.has("mnemonic")) {
        clearTimeout(autoHideTimers.current.get("mnemonic")!)
        autoHideTimers.current.delete("mnemonic")
      }
      return newState
    })
  }

  const copyMnemonic = () => {
    copyToClipboard(mnemonic.join(" "), "Secret phrase copied!", "mnemonic")
  }

  const handleNextOnboarding = () => {
    if (onboardingStep < 2) {
      setOnboardingStep(onboardingStep + 1)
    } else {
      setShowOnboarding(false)
      localStorage.setItem("kuber-onboarding", "true")
    }
  }

  const handleSkipOnboarding = () => {
    setShowOnboarding(false)
    localStorage.setItem("kuber-onboarding", "true")
  }

  const onboardingContent = [
    {
      title: "Generate Your Wallets",
      description:
        "Click 'Add Wallet' to create new Solana or Ethereum wallets. Each wallet is derived from your master secret phrase.",
      highlight: "add-wallet",
    },
    {
      title: "Copy Keys Securely",
      description: "Click on any key or the copy button to securely copy your public and private keys to clipboard.",
      highlight: "copy-keys",
    },
    {
      title: "Manage Your Wallets",
      description: "Switch between list and grid layouts, delete individual wallets, or clear all wallets as needed.",
      highlight: "layout-toggle",
    },
  ]

  const handleShowQR = (publicKey: string, type: string) => {
    setQrWalletData({ publicKey, type })
    setQrModalOpen(true)
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-mono transition-colors duration-300 ease-in-out">
      {showOnboarding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="relative w-full max-w-lg mx-4 bg-white/10 dark:bg-black/20 backdrop-blur-lg border border-white/20 rounded-2xl shadow-2xl p-8 animate-in zoom-in-90 slide-in-from-bottom-4 duration-500">
            <div className="mb-6">
              <h2 className="text-2xl font-bold mb-2">{onboardingContent[onboardingStep].title}</h2>
              <p className="text-muted-foreground">{onboardingContent[onboardingStep].description}</p>
            </div>
            <div className="flex gap-2 mb-6">
              {[0, 1, 2].map((step) => (
                <div
                  key={step}
                  className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                    step === onboardingStep ? "bg-primary scale-105" : "bg-muted"
                  }`}
                />
              ))}
            </div>
            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1 backdrop-blur-sm hover:scale-105 transition-transform bg-transparent"
                onClick={handleSkipOnboarding}
              >
                Skip
              </Button>
              <Button className="flex-1 hover:scale-105 transition-transform" onClick={handleNextOnboarding}>
                {onboardingStep === 2 ? "Get Started" : "Next"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="w-full py-8 flex-1 px-56">
        <header className="flex items-center justify-between mb-16">
          <div className="flex items-center gap-2">
            <Box className="w-6 h-6" />
            <span className="font-semibold leading-7 text-xl">Kuber</span>
            <span className="text-sm text-muted-foreground px-2 py-0.5 bg-muted rounded rounded-xl">
              {"Multi-Chain. One Wallet."}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-muted/50 transition-all duration-200 hover:bg-muted">
              <Shield
                className={`w-4 h-4 transition-all duration-300 ${
                  securityMode ? "text-green-400 animate-pulse" : "text-muted-foreground"
                }`}
              />
              <span className="text-sm font-medium">Security Mode</span>
              <button
                onClick={() => setSecurityMode(!securityMode)}
                className={`relative w-10 h-5 rounded-full transition-all duration-300 ${
                  securityMode ? "bg-green-500" : "bg-muted-foreground/30"
                }`}
              >
                <div
                  className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-all duration-300 ${
                    securityMode ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setIsDark(!isDark)} className="rounded-full text-4xl">
              {isDark ? <Sun className="w-[25px] h-[25px]" /> : <Moon className="w-5 h-5" />}
            </Button>
          </div>
        </header>

        <Card className="mb-8 p-6 border-border w-full transition-all duration-300 ease-out">
          <button
            onClick={toggleMnemonic}
            className="w-full flex items-center justify-between hover:opacity-80 transition-opacity"
          >
            <div className="flex flex-col items-start gap-1">
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-lg">Your Secret Recovery Phrase</h2>
                {securityMode && showMnemonic && (
                  <div className="group relative">
                    <Shield className="w-4 h-4 text-green-400" />
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-black/90 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                      Security Mode active — sensitive info protected
                    </div>
                  </div>
                )}
              </div>
              {!showMnemonic && (
                <p className="text-xs text-muted-foreground">Keep this secure. Never share it with anyone.</p>
              )}
            </div>
            <ChevronDown className={`w-5 h-5 transition-transform duration-300 ${showMnemonic ? "rotate-180" : ""}`} />
          </button>
          {showMnemonic && (
            <div className="animate-in fade-in slide-in-from-top-2 duration-300">
              <div
                onClick={copyMnemonic}
                className={`grid grid-cols-3 gap-3 mt-4 mb-2 cursor-pointer transition-all duration-200 hover:scale-[0.99] active:scale-[0.97] ${
                  copiedItem === "mnemonic" ? "ring-2 ring-green-500 animate-pulse rounded-lg" : ""
                } ${securityMode ? "blur-sm hover:blur-0 transition-all duration-200 opacity-60 hover:opacity-100" : ""}`}
              >
                {mnemonic.map((word, index) => (
                  <div
                    key={index}
                    className="px-4 py-3 bg-muted rounded-lg text-center text-sm transition-all duration-200"
                  >
                    {word}
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground text-center mb-4">
                Click anywhere to copy your secret recovery phrase
              </p>
              <Button
                onClick={() => copyToClipboard(mnemonic.join(" "), "Secret phrase copied!", "mnemonic-btn")}
                variant="outline"
                className="w-full"
              >
                <Copy className="w-4 h-4 mr-2" />
                Copy Secret Phrase
              </Button>
            </div>
          )}
        </Card>

        <div className="mb-8 w-full">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <svg className="w-8 h-8" viewBox="0 0 397.7 311.7" fill="none" xmlns="http://www.w3.org/2000/svg">
                <linearGradient
                  id="solana-gradient"
                  x1="360.879"
                  y1="351.455"
                  x2="141.213"
                  y2="-69.2936"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0" stopColor="#00FFA3" />
                  <stop offset="1" stopColor="#DC1FFF" />
                </linearGradient>
                <path
                  d="M64.6 237.9c2.4-2.4 5.7-3.8 9.2-3.8h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1l62.7-62.7z"
                  fill="url(#solana-gradient)"
                />
                <path
                  d="M64.6 3.8C67.1 1.4 70.4 0 73.8 0h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1L64.6 3.8z"
                  fill="url(#solana-gradient)"
                />
                <path
                  d="M333.1 120.1c-2.4-2.4-5.7-3.8-9.2-3.8H6.5c-5.8 0-8.7 7-4.6 11.1l62.7 62.7c2.4 2.4 5.7 3.8 9.2 3.8h317.4c5.8 0 8.7-7 4.6-11.1l-62.7-62.7z"
                  fill="url(#solana-gradient)"
                />
              </svg>
              <h2 className="text-2xl font-semibold">Solana Wallet</h2>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setLayout((prev) => (prev === "list" ? "grid" : "list"))}
                className="border border-white/10 hover:bg-white/5 transition-all duration-200 hover:scale-[1.03] active:scale-95"
              >
                {layout === "list" ? <LayoutGrid className="w-4 h-4" /> : <List className="w-4 h-4" />}
              </Button>
              <Button onClick={generateSolanaWallet}>Add Wallet</Button>
              <Button onClick={() => handleClearWallets("solana")} variant="destructive">
                Clear Wallets
              </Button>
            </div>
          </div>
          <div
            className={
              layout === "list"
                ? "flex flex-col gap-4 w-full transition-all duration-300 ease-in-out"
                : "grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 w-full transition-all duration-300 ease-in-out"
            }
          >
            {solanaWallets.map((wallet, index) => (
              <Card
                key={wallet.id}
                className={`p-6 border-border relative transition-all duration-300 ease-out
                  hover:shadow-lg hover:-translate-y-1 hover:scale-[1.01]
                  ${deletingWallets.has(wallet.id) ? "opacity-0 scale-[0.98]" : "opacity-100 translate-y-0"}
                  animate-in fade-in slide-in-from-bottom-4`}
              >
                <button
                  onClick={() => handleDeleteWallet(wallet.id, "solana")}
                  // className="absolute top-4 right-4 text-destructive hover:text-destructive/80 transition-colors"
                  className="
  absolute top-4 right-4 
  text-destructive 
  transition-all 
  hover:text-destructive/90 
  hover:drop-shadow-[0_0_6px_rgba(239,68,68,0.6)] 
  cursor-pointer
"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-2 mb-4">
                  <svg className="w-5 h-5" viewBox="0 0 397.7 311.7" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <linearGradient
                      id={`solana-grad-${wallet.id}`}
                      x1="360.879"
                      y1="351.455"
                      x2="141.213"
                      y2="-69.2936"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop offset="0" stopColor="#00FFA3" />
                      <stop offset="1" stopColor="#DC1FFF" />
                    </linearGradient>
                    <path
                      d="M64.6 237.9c2.4-2.4 5.7-3.8 9.2-3.8h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1l62.7-62.7z"
                      fill={`url(#solana-grad-${wallet.id})`}
                    />
                    <path
                      d="M64.6 3.8C67.1 1.4 70.4 0 73.8 0h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1L64.6 3.8z"
                      fill={`url(#solana-grad-${wallet.id})`}
                    />
                    <path
                      d="M333.1 120.1c-2.4-2.4-5.7-3.8-9.2-3.8H6.5c-5.8 0-8.7 7-4.6 11.1l62.7 62.7c2.4 2.4 5.7 3.8 9.2 3.8h317.4c5.8 0 8.7-7 4.6-11.1l-62.7-62.7z"
                      fill={`url(#solana-grad-${wallet.id})`}
                    />
                  </svg>
                  <h3 className="text-xl font-semibold">Wallet {index + 1}</h3>
                  {securityMode && visiblePrivateKeys.has(wallet.id) && (
                    <div className="group relative ml-auto mr-6">
                      <Shield className="w-4 h-4 text-green-400" />
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-black/90 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                        Security Mode active — sensitive info protected
                      </div>
                    </div>
                  )}
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">Public Key</label>
                    <div className="flex items-center gap-2">
                      <code
                        className={`flex-1 px-4 py-2 bg-muted rounded-lg text-sm break-all transition-all duration-200 ${
                          copiedItem === `${wallet.id}-pub` ? "ring-2 ring-green-500 animate-pulse" : ""
                        }`}
                      >
                        {wallet.publicKey}
                      </code>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleShowQR(wallet.publicKey, "Solana")}
                        className="hover:scale-110 transition-transform"
                      >
                        <QrCode className="w-4 h-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => copyToClipboard(wallet.publicKey, "Public key copied!", `${wallet.id}-pub`)}
                        className="hover:scale-110 transition-transform"
                      >
                        <Copy className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">Private Key</label>
                    <div className="flex items-center gap-2">
                      <code
                        className={`flex-1 px-4 py-2 bg-muted rounded-lg text-sm break-all transition-all duration-200 ease-in-out ${
                          visiblePrivateKeys.has(wallet.id)
                            ? securityMode
                              ? "blur-md hover:blur-0 opacity-60 hover:opacity-100"
                              : "blur-0 opacity-100"
                            : "blur-sm"
                        } ${copiedItem === `${wallet.id}-priv` ? "ring-2 ring-green-500 animate-pulse" : ""}`}
                      >
                        {visiblePrivateKeys.has(wallet.id) ? wallet.privateKey : "•".repeat(80)}
                      </code>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => togglePrivateKeyVisibility(wallet.id)}
                        className="hover:scale-110 transition-transform"
                      >
                        {visiblePrivateKeys.has(wallet.id) ? (
                          <EyeOff className="w-4 h-4 transition-all duration-200" />
                        ) : (
                          <Eye className="w-4 h-4 transition-all duration-200" />
                        )}
                      </Button>
                      {visiblePrivateKeys.has(wallet.id) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => copyToClipboard(wallet.privateKey, "Private key copied!", `${wallet.id}-priv`)}
                          className="hover:scale-110 transition-transform"
                        >
                          <Copy className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>

        <div className="mb-8 w-full">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <svg className="w-8 h-8" viewBox="0 0 256 417" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M127.961 0L125.494 8.295V285.168L127.961 287.631L255.922 212.558L127.961 0Z" fill="#627EEA" />
                <path d="M127.962 0L0 212.558L127.962 287.631V154.158V0Z" fill="#8B9FE9" />
                <path
                  d="M127.961 312.187L126.562 313.887V406.844L127.961 417L256 237.192L127.961 312.187Z"
                  fill="#627EEA"
                />
                <path d="M127.962 417V312.187L0 237.192L127.962 417Z" fill="#8B9FE9" />
                <path d="M127.961 287.631L255.922 212.558L127.961 154.158V287.631Z" fill="#4361C5" />
                <path d="M0 212.558L127.962 287.631V154.158L0 212.558Z" fill="#627EEA" />
              </svg>
              <h2 className="text-2xl font-semibold">Ethereum Wallet</h2>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setLayout((prev) => (prev === "list" ? "grid" : "list"))}
                className="border border-white/10 hover:bg-white/5 transition-all duration-200 hover:scale-[1.03] active:scale-95"
              >
                {layout === "list" ? <LayoutGrid className="w-4 h-4" /> : <List className="w-4 h-4" />}
              </Button>
              <Button onClick={generateEthereumWallet}>Add Wallet</Button>
              <Button onClick={() => handleClearWallets("ethereum")} variant="destructive">
                Clear Wallets
              </Button>
            </div>
          </div>
          <div
            className={
              layout === "list"
                ? "flex flex-col gap-4 w-full transition-all duration-300 ease-in-out"
                : "grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 w-full transition-all duration-300 ease-in-out"
            }
          >
            {ethereumWallets.map((wallet, index) => (
              <Card
                key={wallet.id}
                className={`p-6 border-border relative transition-all duration-300 ease-out
                  hover:shadow-lg hover:-translate-y-1 hover:scale-[1.01]
                  ${deletingWallets.has(wallet.id) ? "opacity-0 scale-[0.98]" : "opacity-100 translate-y-0"}
                  animate-in fade-in slide-in-from-bottom-4`}
              >
                <button
                  onClick={() => handleDeleteWallet(wallet.id, "ethereum")}
                  // className="absolute top-4 right-4 text-destructive hover:text-destructive/80 transition-colors"
                  className="
  absolute top-4 right-4 
  text-destructive 
  transition-all 
  hover:text-destructive/90 
  hover:drop-shadow-[0_0_6px_rgba(239,68,68,0.6)] 
  cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-2 mb-4">
                  <svg className="w-5 h-5" viewBox="0 0 256 417" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M127.961 0L125.494 8.295V285.168L127.961 287.631L255.922 212.558L127.961 0Z"
                      fill="#627EEA"
                    />
                    <path d="M127.962 0L0 212.558L127.962 287.631V154.158V0Z" fill="#8B9FE9" />
                    <path
                      d="M127.961 312.187L126.562 313.887V406.844L127.961 417L256 237.192L127.961 312.187Z"
                      fill="#627EEA"
                    />
                    <path d="M127.962 417V312.187L0 237.192L127.962 417Z" fill="#8B9FE9" />
                    <path d="M127.961 287.631L255.922 212.558L127.961 154.158V287.631Z" fill="#4361C5" />
                    <path d="M0 212.558L127.962 287.631V154.158L0 212.558Z" fill="#627EEA" />
                  </svg>
                  <h3 className="text-xl font-semibold">Wallet {index + 1}</h3>
                  {securityMode && visiblePrivateKeys.has(wallet.id) && (
                    <div className="group relative ml-auto mr-6">
                      <Shield className="w-4 h-4 text-green-400" />
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-black/90 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                        Security Mode active — sensitive info protected
                      </div>
                    </div>
                  )}
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">Public Key</label>
                    <div className="flex items-center gap-2">
                      <code
                        className={`flex-1 px-4 py-2 bg-muted rounded-lg text-sm break-all transition-all duration-200 ${
                          copiedItem === `${wallet.id}-pub` ? "ring-2 ring-green-500 animate-pulse" : ""
                        }`}
                      >
                        {wallet.publicKey}
                      </code>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleShowQR(wallet.publicKey, "Ethereum")}
                        className="hover:scale-110 transition-transform"
                      >
                        <QrCode className="w-4 h-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => copyToClipboard(wallet.publicKey, "Public key copied!", `${wallet.id}-pub`)}
                        className="hover:scale-110 transition-transform"
                      >
                        <Copy className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">Private Key</label>
                    <div className="flex items-center gap-2">
                      <code
                        className={`flex-1 px-4 py-2 bg-muted rounded-lg text-sm break-all transition-all duration-200 ease-in-out ${
                          visiblePrivateKeys.has(wallet.id)
                            ? securityMode
                              ? "blur-md hover:blur-0 opacity-60 hover:opacity-100"
                              : "blur-0 opacity-100"
                            : "blur-sm"
                        } ${copiedItem === `${wallet.id}-priv` ? "ring-2 ring-green-500 animate-pulse" : ""}`}
                      >
                        {visiblePrivateKeys.has(wallet.id) ? wallet.privateKey : "•".repeat(66)}
                      </code>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => togglePrivateKeyVisibility(wallet.id)}
                        className="hover:scale-110 transition-transform"
                      >
                        {visiblePrivateKeys.has(wallet.id) ? (
                          <EyeOff className="w-4 h-4 transition-all duration-200" />
                        ) : (
                          <Eye className="w-4 h-4 transition-all duration-200" />
                        )}
                      </Button>
                      {visiblePrivateKeys.has(wallet.id) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => copyToClipboard(wallet.privateKey, "Private key copied!", `${wallet.id}-priv`)}
                          className="hover:scale-110 transition-transform"
                        >
                          <Copy className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </div>

      <footer className="w-full py-4 text-center text-sm text-muted-foreground border-t border-border bg-background">
        Designed and Developed by Ayush.
      </footer>

      <AlertDialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <AlertDialogContent className="font-mono">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Wallet?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this wallet? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
  onClick={confirmDeleteWallet}
  className="
    bg-red-500/20 
    backdrop-blur-md 
    text-red-300 
    border border-red-500/30 
    hover:bg-red-500/30 
    hover:text-red-200 
    transition-all 
  "
>
  Delete
</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={clearModalOpen} onOpenChange={setClearModalOpen}>
        <AlertDialogContent className="font-mono">
          <AlertDialogHeader>
            <AlertDialogTitle>Clear All Wallets?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to clear all {pendingClear} wallets? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmClearWallets} className=" bg-red-500/20 
    backdrop-blur-md 
    text-red-300 
    border border-red-500/30 
    hover:bg-red-500/30 
    hover:text-red-200 
    transition-all ">
              Clear All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={secureCopyModalOpen} onOpenChange={setSecureCopyModalOpen}>
        <AlertDialogContent className="font-mono animate-in zoom-in-90 duration-200">
          <AlertDialogHeader>
            <div className="flex items-center gap-2 mb-2">
              <Shield className="w-5 h-5 text-yellow-500" />
              <AlertDialogTitle>Copy Sensitive Info?</AlertDialogTitle>
            </div>
            <AlertDialogDescription>
              Anyone with this key can access your wallet. Are you sure you want to copy it?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingCopy(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmSecureCopy}
              className="bg-yellow-600 hover:bg-yellow-700 transition-colors"
            >
              Copy
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={qrModalOpen} onOpenChange={setQrModalOpen}>
        <AlertDialogContent className="font-mono max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{qrWalletData?.type} Wallet Address</AlertDialogTitle>
            <AlertDialogDescription className="flex flex-col items-center gap-4 pt-4">
              {qrWalletData && (
                <>
                  <div className="bg-white p-4 rounded-lg border border-border">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(
                        qrWalletData.publicKey,
                      )}`}
                      alt="QR Code"
                      className="w-48 h-48"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground text-center">Scan to share your public address</p>
                  <code className="px-3 py-2 bg-muted rounded text-xs break-all text-center max-w-full">
                    {qrWalletData.publicKey}
                  </code>
                  <Button
                    onClick={() => {
                      copyToClipboard(qrWalletData.publicKey, "Address copied!")
                    }}
                    variant="outline"
                    className="w-full"
                  >
                    <Copy className="w-4 h-4 mr-2" />
                    Copy Address
                  </Button>
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setQrModalOpen(false)}>Close</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Toaster />
    </div>
  )
}
