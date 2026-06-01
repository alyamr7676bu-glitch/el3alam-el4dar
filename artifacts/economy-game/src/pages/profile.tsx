import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  useGetPlayer,
  getGetPlayerQueryKey,
  useUpdateProfile,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { User, Image, Save } from "lucide-react";

export default function ProfilePage() {
  const { playerId } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: player, isLoading } = useGetPlayer(playerId!, {
    query: { enabled: !!playerId, queryKey: getGetPlayerQueryKey(playerId!) },
  });

  const updateProfile = useUpdateProfile();

  const [username, setUsername] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  const refresh = () => queryClient.invalidateQueries({ queryKey: getGetPlayerQueryKey(playerId!) });

  const handleSave = () => {
    const data: any = { playerId: playerId! };
    if (username.trim()) data.username = username.trim();
    if (imageUrl.trim()) data.imageUrl = imageUrl.trim();

    if (!username.trim() && !imageUrl.trim()) {
      toast({ title: "لم تدخل أي بيانات", variant: "destructive" });
      return;
    }

    updateProfile.mutate(
      { data },
      {
        onSuccess: (res) => {
          refresh();
          toast({ title: res.message });
          setUsername("");
          setImageUrl("");
        },
        onError: (err: any) => toast({ title: "خطأ", description: err?.message, variant: "destructive" }),
      }
    );
  };

  if (isLoading || !player) {
    return <Skeleton className="h-96 w-full max-w-2xl mx-auto" />;
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in duration-500 pt-10">
      <Card className="border-border shadow-2xl bg-card">
        <CardHeader className="text-center pb-6">
          <div className="mx-auto w-16 h-16 bg-primary/10 flex items-center justify-center rounded-2xl mb-4 border border-primary/20">
            <User className="w-8 h-8 text-primary" />
          </div>
          <CardTitle className="text-3xl font-black">البروفايل</CardTitle>
          <CardDescription>عدّل اسمك وصورتك الشخصية.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Current info */}
          <div className="flex items-center gap-4 p-4 bg-muted/50 rounded-xl border border-border/50">
            {player.imageUrl ? (
              <img src={player.imageUrl} alt="" className="w-16 h-16 rounded-full object-cover border border-border" />
            ) : (
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center border border-primary/20">
                <User className="w-8 h-8 text-primary" />
              </div>
            )}
            <div>
              <p className="text-lg font-bold">{player.username}</p>
              <p className="text-sm text-muted-foreground">مستوى {player.level} — {player.job}</p>
            </div>
          </div>

          {/* Edit form */}
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-sm font-bold">اسم جديد</label>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={player.username}
                className="h-11 bg-background/50"
                maxLength={20}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-bold">رابط صورة جديدة</label>
              <Input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder={player.imageUrl || "https://example.com/image.png"}
                className="h-11 bg-background/50"
              />
            </div>
          </div>

          <Button
            className="w-full h-12 text-base gap-2"
            onClick={handleSave}
            disabled={updateProfile.isPending}
          >
            <Save className="w-5 h-5" />
            {updateProfile.isPending ? "جاري الحفظ..." : "حفظ التغييرات"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
