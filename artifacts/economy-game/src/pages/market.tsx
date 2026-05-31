import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { 
  useGetMarket, 
  useGetPlayer,
  getGetPlayerQueryKey,
  useBuyInvestment,
  useSellInvestment
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";

export default function MarketPage() {
  const { playerId } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: player } = useGetPlayer(playerId!, {
    query: { enabled: !!playerId, queryKey: getGetPlayerQueryKey(playerId!) }
  });

  const { data: market, isLoading } = useGetMarket({
    query: { refetchInterval: 10000 } as any
  });

  const buyMutation = useBuyInvestment();
  const sellMutation = useSellInvestment();

  const [quantities, setQuantities] = useState<Record<string, string>>({});

  const handleBuy = (assetKey: string) => {
    const qty = parseInt(quantities[assetKey] || "0");
    if (!qty || qty <= 0) return;
    
    buyMutation.mutate({ data: { playerId: playerId!, assetKey, quantity: qty } }, {
      onSuccess: (res) => {
        queryClient.invalidateQueries({ queryKey: getGetPlayerQueryKey(playerId!) });
        toast({ title: res.message });
        setQuantities({ ...quantities, [assetKey]: "" });
      },
      onError: (err: any) => toast({ title: "خطأ", description: err.message, variant: "destructive" })
    });
  };

  const handleSell = (assetKey: string) => {
    const qty = parseInt(quantities[assetKey] || "0");
    if (!qty || qty <= 0) return;
    
    sellMutation.mutate({ data: { playerId: playerId!, assetKey, quantity: qty } }, {
      onSuccess: (res) => {
        queryClient.invalidateQueries({ queryKey: getGetPlayerQueryKey(playerId!) });
        toast({ title: res.message });
        setQuantities({ ...quantities, [assetKey]: "" });
      },
      onError: (err: any) => toast({ title: "خطأ", description: err.message, variant: "destructive" })
    });
  };

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[1,2,3].map(i => <Skeleton key={i} className="h-64" />)}
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex justify-between items-center bg-card p-4 rounded-lg border border-border shadow-sm">
        <h1 className="text-2xl font-black">سوق الاستثمار</h1>
        <div className="text-lg font-mono">الكاش المتوفر: <span className="text-green-500 font-bold">${player?.cash || 0}</span></div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {market?.map((item) => {
          const myInv = player?.investments?.find(i => i.assetKey === item.key);
          const qty = quantities[item.key] || "";
          const diff = item.currentPrice - item.basePrice;
          const trend = diff > 0 ? "text-green-500" : diff < 0 ? "text-destructive" : "text-muted-foreground";
          
          return (
            <Card key={item.key} className="bg-card/50 hover:bg-card transition-colors border-border/50">
              <CardHeader className="pb-2 flex flex-row items-center gap-4">
                <div className="text-4xl">{item.emoji}</div>
                <div>
                  <CardTitle className="text-xl">{item.name}</CardTitle>
                  <p className="text-sm text-muted-foreground">السعر الأساسي: ${item.basePrice}</p>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between items-end border-b border-border/50 pb-4">
                  <span className="text-muted-foreground text-sm">السعر الحالي</span>
                  <span className={`text-3xl font-black ${trend}`}>${item.currentPrice}</span>
                </div>
                
                <div className="bg-background/50 p-3 rounded-md text-sm flex justify-between items-center">
                  <span>تمتلك: <strong className="text-foreground">{myInv?.quantity || 0}</strong></span>
                  {myInv && myInv.quantity > 0 && (
                    <span className="text-muted-foreground">متوسط الشراء: ${myInv.avgBuyPrice}</span>
                  )}
                </div>

                <div className="flex gap-2">
                  <Input 
                    type="number" 
                    placeholder="الكمية..." 
                    value={qty}
                    onChange={(e) => setQuantities({ ...quantities, [item.key]: e.target.value })}
                    className="font-mono text-center"
                  />
                </div>
              </CardContent>
              <CardFooter className="flex gap-2">
                <Button 
                  className="flex-1" 
                  onClick={() => handleBuy(item.key)} 
                  disabled={buyMutation.isPending || !qty}
                >
                  شراء
                </Button>
                <Button 
                  variant="secondary" 
                  className="flex-1" 
                  onClick={() => handleSell(item.key)}
                  disabled={sellMutation.isPending || !qty || !myInv || myInv.quantity < parseInt(qty)}
                >
                  بيع
                </Button>
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </div>
  );
}